import { args, BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import app from '@adonisjs/core/services/app'
import sharp from 'sharp'
import { composeAiOnlyMotorMold } from '#lib/ai_only_mold'

/**
 * Re-runs composeAiOnlyMotorMold on a generation and writes preview panels.
 * Usage: node ace smoke:ai-only-mold [generationId]
 */
export default class SmokeAiOnlyMold extends BaseCommand {
  static commandName = 'smoke:ai-only-mold'
  static description =
    'Pós-processa ia-resposta-bruta com composeAiOnlyMotorMold (painel intacto + fundo liso)'

  static options: CommandOptions = {
    startApp: true,
  }

  @args.string({ description: 'ID da geração', required: false })
  declare generationId?: string

  async run() {
    const genId = this.generationId || '118'
    const genDir = app.makePath(`storage/uploads/generations/${genId}`)
    const outDir = app.makePath(`storage/postprocess-lab/backend-v07e-gen${genId}`)
    await mkdir(outDir, { recursive: true })

    const raw = await readFile(path.join(genDir, 'ia-resposta-bruta.png'))
    const logoDir = path.join(genDir, 'print-shop-logo')
    const logoFiles = await readdir(logoDir)
    const logoHit = logoFiles.find((f) => /\.(png|jpe?g|webp)$/i.test(f))
    if (!logoHit) {
      this.logger.error('Logo da estamparia não encontrada')
      this.exitCode = 1
      return
    }
    const logo = await readFile(path.join(logoDir, logoHit))

    this.logger.info(`gen ${genId} — composeAiOnlyMotorMold @ 300 DPI…`)
    const t0 = Date.now()
    const result = await composeAiOnlyMotorMold(
      raw,
      { primaria: '#FFFFFF', secundaria: '#000000' },
      { printShopLogoPng: logo }
    )
    this.logger.success(
      `OK em ${((Date.now() - t0) / 1000).toFixed(1)}s — ${result.panelPrintPngs.length} painéis`
    )

    const previewMap: Record<string, { name: string; w: number; h: number }> = {
      painel_frente: { name: 'frente', w: 1200, h: 1560 },
      painel_costas: { name: 'costas', w: 1200, h: 1560 },
      manga_e: { name: 'manga_e', w: 1060, h: 480 },
      manga_d: { name: 'manga_d', w: 1060, h: 480 },
    }

    const meta: { key: string; w?: number; h?: number; bytes: number }[] = []
    for (const { key, buffer } of result.panelPrintPngs) {
      const m = await sharp(buffer).metadata()
      meta.push({ key, w: m.width, h: m.height, bytes: buffer.length })
      await writeFile(path.join(outDir, `${key}-full.png`), buffer)

      const pv = previewMap[key]
      if (pv) {
        const jpg = await sharp(buffer)
          .resize(pv.w, pv.h, { fit: 'fill' })
          .jpeg({ quality: 90 })
          .toBuffer()
        await writeFile(path.join(outDir, `${pv.name}.jpg`), jpg)
      }
    }

    await writeFile(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2))
    this.logger.info(`Saída: ${outDir}`)
    for (const row of meta) {
      this.logger.info(`  ${row.key}: ${row.w}×${row.h} (${(row.bytes / 1e6).toFixed(1)} MB)`)
    }
  }
}
