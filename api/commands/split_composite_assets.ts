import { args, BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import sharp from 'sharp'
import app from '@adonisjs/core/services/app'
import {
  persistCatalogCompositeSplitAssets,
  readCatalogCompositeSplitSource,
} from '#lib/catalog_composite_asset_splitter'

/**
 * Reexecuta o recorte da folha composta (mesma função da pipeline).
 * Usage: node ace split:composite-assets {generationId}
 */
export default class SplitCompositeAssets extends BaseCommand {
  static commandName = 'split:composite-assets'
  static description =
    'Recorta a coluna 3D detectada (mockup frente+verso) + 4 matrizes 2D transparentes'

  static options: CommandOptions = {
    startApp: true,
  }

  @args.string({ description: 'ID da geração' })
  declare generationId: string

  async run() {
    const genId = this.generationId.trim()
    if (!/^\d+$/.test(genId)) {
      this.logger.error('Informe o ID numérico da geração.')
      this.exitCode = 1
      return
    }

    const dir = app.makePath(`storage/uploads/generations/${genId}`)
    let source: { buffer: Buffer; filename: string }
    try {
      source = await readCatalogCompositeSplitSource(dir)
    } catch (err) {
      this.logger.error(err instanceof Error ? err.message : String(err))
      this.exitCode = 1
      return
    }

    this.logger.info(`gen ${genId} — fonte ${source.filename} (${source.buffer.length} bytes)`)
    const t0 = Date.now()
    const result = await persistCatalogCompositeSplitAssets(dir, source.buffer)
    const elapsed = ((Date.now() - t0) / 1000).toFixed(1)

    this.logger.success(`OK em ${elapsed}s — fallback=${result.meta.usedFallback} painéisDetectados=${result.meta.panelCountDetected}`)
    this.logger.info(`Saída: ${dir}`)
    this.logger.info(
      `  canvas ${result.meta.sourceWidth}×${result.meta.sourceHeight}  seamX=${result.meta.seamX}  ratio=${result.meta.mockupWidthRatio.toFixed(3)}`
    )

    const rows: Array<[string, Buffer]> = [
      [result.files.mockup3d, result.mockup3dPng],
      [result.files.front, result.frontPng],
      [result.files.back, result.backPng],
      [result.files.sleeveLeft, result.sleeveLeftPng],
      [result.files.sleeveRight, result.sleeveRightPng],
    ]
    for (const [name, buffer] of rows) {
      const m = await sharp(buffer).metadata()
      const boxKey =
        name === result.files.mockup3d
          ? 'mockup3d'
          : name === result.files.front
            ? 'front'
            : name === result.files.back
              ? 'back'
              : name === result.files.sleeveLeft
                ? 'sleeveLeft'
                : 'sleeveRight'
      const box = result.meta.boxes[boxKey]
      this.logger.info(
        `  ${name}: ${m.width}×${m.height}  box=${box.x},${box.y} ${box.w}×${box.h}  ${(buffer.length / 1024).toFixed(0)} KB`
      )
    }
  }
}
