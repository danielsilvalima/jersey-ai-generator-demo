import { args, BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import app from '@adonisjs/core/services/app'
import sharp from 'sharp'
import { composePanelMold } from '#lib/composer/panel_composer'
import { getScenario } from '#lib/scenarios/catalog'
import { buildLabPatternFixture, buildPatternJobPrompt } from '#lib/ai/jobs/pattern_job'

/**
 * Fase 1 lab — Composer V2 cenários A (0 IA) e B (pattern fixture, 0 tokens).
 *
 * Usage:
 *   node ace smoke:composer-v2 A
 *   node ace smoke:composer-v2 B
 *   node ace smoke:composer-v2 B --generation=122
 *   node ace smoke:composer-v2 B --pattern=path/to/tile.png
 */
export default class SmokeComposerV2 extends BaseCommand {
  static commandName = 'smoke:composer-v2'
  static description = 'Lab Composer V2 — cenário A (só composição) ou B (pattern + composição)'

  static options: CommandOptions = {
    startApp: true,
  }

  @args.string({ description: 'Cenário A ou B', required: false })
  declare scenario?: string

  @flags.string({ description: 'Generation id for uploads (logo/crest)', alias: 'g' })
  declare generation?: string

  @flags.string({ description: 'Optional pattern PNG for scenario B (else lab fixture)' })
  declare pattern?: string

  @flags.string({ description: 'Primary hex', alias: 'p' })
  declare primary?: string

  @flags.string({ description: 'Secondary hex', alias: 's' })
  declare secondary?: string

  async run() {
    const scenarioId = (this.scenario || 'A').trim().toUpperCase()
    const scenario = getScenario(scenarioId)
    const genId = this.generation || '122'
    const genDir = app.makePath(`storage/uploads/generations/${genId}`)
    const outDir = app.makePath(
      `storage/postprocess-lab/v2b-composer-scenario-${scenarioId.toLowerCase()}-gen${genId}`
    )
    await mkdir(outDir, { recursive: true })

    const logoDir = path.join(genDir, 'print-shop-logo')
    const refDir = path.join(genDir, 'references')
    const logoFiles = await readdir(logoDir)
    const refFiles = await readdir(refDir)
    const logoHit = logoFiles.find((f) => /\.(png|jpe?g|webp)$/i.test(f))
    const refHit = refFiles.find((f) => /\.(png|jpe?g|webp)$/i.test(f))
    if (!logoHit || !refHit) {
      this.logger.error(`Uploads incompletos em generations/${genId} (logo + referência)`)
      this.exitCode = 1
      return
    }

    const logo = await readFile(path.join(logoDir, logoHit))
    const crest = await readFile(path.join(refDir, refHit))
    const palette = {
      primaria: this.primary || '#FFFFFF',
      secundaria: this.secondary || '#0D4A2E',
      destaque: '#E8C021',
    }

    let patternPng: Buffer | undefined
    let patternSource = 'none'
    if (scenario.plugins.allOverPattern) {
      if (this.pattern) {
        patternPng = await readFile(this.pattern)
        patternSource = this.pattern
      } else {
        // Prefer real sleeve crop from gen as pattern stand-in (still 0 new AI calls).
        const sleevePath = path.join(genDir, 'painel-manga_e-300dpi.png')
        try {
          patternPng = await readFile(sleevePath)
          patternSource = `generations/${genId}/painel-manga_e-300dpi.png`
        } catch {
          patternPng = await buildLabPatternFixture(palette)
          patternSource = 'lab_fixture_diagonal'
        }
      }
      await writeFile(path.join(outDir, '00-pattern-input.png'), patternPng)
      await writeFile(
        path.join(outDir, '00-pattern-job-prompt.txt'),
        buildPatternJobPrompt({
          palette,
          patternBrief:
            'faixas diagonais irregulares verde escuro e amarelo sobre fundo branco',
        })
      )
    }

    this.logger.info(`Composer V2 — cenário ${scenarioId} (${scenario.label})`)
    this.logger.info(`  expected AI image calls: ${scenario.expectedAiImageCalls}`)
    this.logger.info(`  this lab AI calls: 0 (composition only)`)
    this.logger.info(`  logo: ${logoHit}`)
    this.logger.info(`  crest: ${refHit}`)
    if (patternSource !== 'none') this.logger.info(`  pattern: ${patternSource}`)

    const t0 = Date.now()
    const result = await composePanelMold({
      scenarioId,
      palette,
      printShopLogoPng: logo,
      clientCrestPng: crest,
      patternPng,
      prompt: 'VILA FORTE número 10 nome JOGADOR',
      clientBrief: {
        clubName: 'VILA FORTE',
        playerNumber: '10',
        playerName: 'JOGADOR',
      },
      style: 'streetwear',
    })

    const previewMap: Record<string, { name: string; w: number; h: number }> = {
      painel_frente: { name: 'frente', w: 1200, h: 1560 },
      painel_costas: { name: 'costas', w: 1200, h: 1560 },
      manga_e: { name: 'manga_e', w: 1060, h: 480 },
      manga_d: { name: 'manga_d', w: 1060, h: 480 },
    }

    const meta: Record<string, unknown> = {
      composer: 'v2_panel_composer',
      scenarioId,
      scenarioLabel: scenario.label,
      plugins: scenario.plugins,
      expectedAiImageCalls: scenario.expectedAiImageCalls,
      labAiImageCalls: 0,
      patternSource,
      palette,
      generationId: genId,
      panels: [] as { key: string; w?: number; h?: number; bytes: number }[],
    }

    for (const { key, buffer } of result.panelPrintPngs) {
      const m = await sharp(buffer).metadata()
      ;(meta.panels as object[]).push({ key, w: m.width, h: m.height, bytes: buffer.length })
      await writeFile(path.join(outDir, `${key}-full.png`), buffer)
      const pv = previewMap[key]
      if (pv) {
        const jpg = await sharp(buffer)
          .resize(pv.w, pv.h, { fit: 'fill' })
          .jpeg({ quality: 92 })
          .toBuffer()
        await writeFile(path.join(outDir, `${pv.name}.jpg`), jpg)
      }
    }

    await writeFile(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2))
    this.logger.success(
      `OK em ${((Date.now() - t0) / 1000).toFixed(1)}s — ${result.panelPrintPngs.length} painéis`
    )
    this.logger.info(`Saída: ${outDir}`)
    for (const row of meta.panels as { key: string; w?: number; h?: number }[]) {
      this.logger.info(`  ${row.key}: ${row.w}×${row.h}`)
    }
  }
}
