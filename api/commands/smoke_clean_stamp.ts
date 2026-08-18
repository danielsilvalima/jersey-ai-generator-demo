import { args, BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import app from '@adonisjs/core/services/app'
import sharp from 'sharp'
import { composeSublimationMold } from '#lib/matriz_composer'
import { extractMotorPanelCrops } from '#lib/ai_only_mold'

/**
 * Pós-processo gabarito: fundo limpo + brasão + logo marca (peito/costas) + tipografia.
 * Usage: node ace smoke:clean-stamp [generationId]
 */
export default class SmokeCleanStamp extends BaseCommand {
  static commandName = 'smoke:clean-stamp'
  static description =
    'Pós-processa geração: padrão IA + logo GAD peito/costas + brasão + tipografia local'

  static options: CommandOptions = {
    startApp: true,
  }

  @args.string({ description: 'ID da geração', required: false })
  declare generationId?: string

  @flags.string({ description: 'Cor primária (hex)', alias: 'p' })
  declare primary?: string

  @flags.string({ description: 'Cor secundária (hex)', alias: 's' })
  declare secondary?: string

  async run() {
    const genId = this.generationId || '121'
    const genDir = app.makePath(`storage/uploads/generations/${genId}`)
    const outDir = app.makePath(`storage/postprocess-lab/v14-fix-gen${genId}`)
    await mkdir(outDir, { recursive: true })

    const logoDir = path.join(genDir, 'print-shop-logo')
    const refDir = path.join(genDir, 'references')
    const logoFiles = await readdir(logoDir)
    const refFiles = await readdir(refDir)
    const logoHit = logoFiles.find((f) => /\.(png|jpe?g|webp)$/i.test(f))
    const refHit = refFiles.find((f) => /\.(png|jpe?g|webp)$/i.test(f))
    if (!logoHit) {
      this.logger.error('print-shop-logo não encontrada')
      this.exitCode = 1
      return
    }
    if (!refHit) {
      this.logger.error('references não encontrada')
      this.exitCode = 1
      return
    }

    const logo = await readFile(path.join(logoDir, logoHit))
    const reference = await readFile(path.join(refDir, refHit))
    let raw: Buffer | null = null
    try {
      raw = await readFile(path.join(genDir, 'ia-resposta-bruta.png'))
    } catch {
      this.logger.warning('ia-resposta-bruta.png ausente — sem padrão IA no corpo')
    }

    const primary = this.primary || '#FFFFFF'
    const secondary = this.secondary || '#0D4A2E'
    const palette = { primaria: primary, secundaria: secondary, destaque: '#E8C021' }

    this.logger.info(`gen ${genId} — híbrido (padrão IA + selos) @ 300 DPI…`)
    this.logger.info(`  logo: ${logoHit}`)
    this.logger.info(`  ref:  ${refHit}`)

    if (raw) {
      try {
        const crops = await extractMotorPanelCrops(raw)
        await writeFile(path.join(outDir, '00-crop-front.png'), crops.front)
        await writeFile(path.join(outDir, '00-crop-back.png'), crops.back)
        await writeFile(path.join(outDir, '00-crop-sleeveL.png'), crops.sleeveL)
        await writeFile(path.join(outDir, '00-crop-sleeveR.png'), crops.sleeveR)
      } catch (err) {
        this.logger.warning(`crop falhou: ${err instanceof Error ? err.message : err}`)
      }
    }

    const t0 = Date.now()
    const result = await composeSublimationMold(raw, palette, {
      printShopLogoPng: logo,
      referencePng: reference,
      prompt: 'VILA FORTE número 10 nome JOGADOR',
      clientBrief: {
        clubName: 'VILA FORTE',
        playerNumber: '10',
        playerName: 'JOGADOR',
      },
      style: 'streetwear',
      fourPanelLayout: true,
      teamNamePlacement: 'back',
    })
    this.logger.success(
      `OK em ${((Date.now() - t0) / 1000).toFixed(1)}s — ${result.panelPrintPngs.length} painéis`
    )

    const previewMap: Record<string, { name: string; w: number; h: number }> = {
      painel_frente: { name: 'frente', w: 1200, h: 1560 },
      painel_costas: { name: 'costas', w: 1200, h: 1560 },
      manga_e: { name: 'manga_e', w: 1060, h: 480 },
      manga_d: { name: 'manga_d', w: 1060, h: 480 },
    }

    const meta: Record<string, unknown> = {
      generationId: genId,
      mode: 'hybrid_ai_pattern_plus_stamps',
      teamNamePlacement: 'back',
      typography: 'ai_back_preserved_plus_gad',
      palette,
      brandLogo: 'peito direito (viewer-left) + costas acima do time (com shift se preciso)',
      clientCrest: 'peito esquerdo (viewer-right) — branco interno preservado',
      frontBase: 'sleeve pattern + intact crest stamp + GAD',
      backBase: 'AI back typography preserved + GAD logo above team',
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
    this.logger.info(`Saída: ${outDir}`)
    for (const row of meta.panels as { key: string; w?: number; h?: number }[]) {
      this.logger.info(`  ${row.key}: ${row.w}×${row.h}`)
    }
  }
}
