import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import app from '@adonisjs/core/services/app'
import sharp from 'sharp'
import { PNG } from 'pngjs'
import { encode as encodeJpeg } from 'jpeg-js'
import type ArtGeneration from '#models/art_generation'
import type { BrandPalette } from '#models/art_generation'
import { resolveAccentColor } from '#lib/brand_palette'
import { composeChestPrintFlatArt } from '#lib/flat_art_composer'
import { composeMockupJpeg } from '#lib/mockup_composer'
import type { MoldPanelsConfig } from '#lib/mold_template'
import { buildGenerationPrompts, type ClientBrief, type ProductionMode } from '#lib/prompt_builder'
import type { ElementPositions } from '#lib/reference_overlay'
import { runSportsGenerationCycle } from '#lib/sports_generation_cycle'
import { hasImageMotorConfigured } from '#lib/image_motor_config'
import { logAndSanitizeMissingMotor } from '#lib/image_motor_errors'
import ArtImageService, { ImageGenerationError } from '#services/art_image_service'
import { validateJerseyProductionReadiness } from '#lib/jersey_production_gate'
import { isAiOnlyJerseyArt, shouldPreferSports2dCycle, shouldUseMockImageMotor } from '#lib/jersey_pipeline_mode'
import { saveMotorIaAuditSnapshot } from '#lib/motor_ia_audit'
import { writeGenerationPreviewThumbs } from '#lib/preview_thumbs'
import { persistCatalogCompositeSplitAssets } from '#lib/catalog_composite_asset_splitter'
import { hasExtraAssets } from '#lib/extra_assets/legacy_adapter'
import { isFootballCatalogComposite, isTeeCatalogComposite } from '#lib/extra_assets/output_mode'
import { upsertGenerationStep } from '#lib/extra_assets/steps'
import { renderCanonicalMockupGuidePng } from '#lib/extra_assets/canonical_mockup'
import type { ExtraAssetsDocumentV1 } from '#lib/extra_assets/types'
import MockupAssetService from '#services/mockup_asset_service'

function hexToRgb(hex: string) {
  const h = hex.replace('#', '')
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h
  const n = parseInt(full, 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

function renderPlaceholderBitmap(width: number, height: number, palette: BrandPalette): Buffer {
  const p = hexToRgb(palette.primaria)
  const s = hexToRgb(palette.secundaria)
  const d = hexToRgb(resolveAccentColor(palette))
  const png = new PNG({ width, height, colorType: 6, inputColorType: 6, inputHasAlpha: true })

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (width * y + x) << 2
      const t = (x + y) / (width + height)
      const u = x / width
      const v = y / height
      const inCircle = Math.hypot(u - 0.5, v - 0.45) < 0.38
      let r = Math.round(p.r * (1 - t) + s.r * t)
      let g = Math.round(p.g * (1 - t) + s.g * t)
      let b = Math.round(p.b * (1 - t) + s.b * t)
      let a = 255
      if (inCircle) {
        r = Math.round((r + d.r) / 2)
        g = Math.round((g + d.g) / 2)
        b = Math.round((b + d.b) / 2)
      } else {
        a = 0
      }
      png.data[idx] = r
      png.data[idx + 1] = g
      png.data[idx + 2] = b
      png.data[idx + 3] = a
    }
  }

  return PNG.sync.write(png)
}

function pngBufferToJpeg(pngBuffer: Buffer): Buffer {
  const png = PNG.sync.read(pngBuffer)
  const { width, height, data } = png
  const rgba = Buffer.from(data)
  return Buffer.from(encodeJpeg({ data: rgba, width, height }, 88).data)
}

async function pathExists(absolutePath: string): Promise<boolean> {
  try {
    await access(absolutePath)
    return true
  } catch {
    return false
  }
}

export type GenerationProcessOptions = {
  clientBrief?: ClientBrief
  moldPanels?: MoldPanelsConfig
  moldOnly?: boolean
  productionMode?: ProductionMode
  elementPositions?: ElementPositions
  referenceRasters?: Buffer[]
  printShopLogoRaster?: Buffer
  mockup3dRaster?: Buffer
  outputMode?: string
  artLayout?: string
  patternBrief?: string
  teamNamePlacement?: string
  teeReferenceMode?: string
  colorMode?: string
  extraAssets?: ExtraAssetsDocumentV1 | null
  resumeAssetPassOnly?: boolean
}

export type GenerationProcessResult = {
  ideogramWarning: string | null
}

export default class GenerationPipelineService {
  static async seedArtifactsIfMissing(generationId: number, palette: BrandPalette): Promise<void> {
    const relDir = `uploads/generations/${generationId}`
    const dir = app.makePath('storage', relDir)
    const artPath = `${dir}/arte.png`
    const mockPath = `${dir}/mockup.jpg`
    const [hasPng, hasJpg] = await Promise.all([pathExists(artPath), pathExists(mockPath)])
    if (hasPng && hasJpg) return
    await mkdir(dir, { recursive: true })
    const pngBuffer = renderPlaceholderBitmap(900, 900, palette)
    const jpgBuffer = pngBufferToJpeg(pngBuffer)
    await writeFile(artPath, pngBuffer)
    await writeFile(mockPath, jpgBuffer)
  }

  async process(
    generation: ArtGeneration,
    options: GenerationProcessOptions = {}
  ): Promise<GenerationProcessResult> {
    const palette = generation.brandPalette
    const clientBrief = options.clientBrief
    const moldPanels = options.moldPanels
    const moldOnly = options.moldOnly === true
    const productionMode = options.productionMode ?? 'sublimation_total'
    const userPrompt = generation.prompt
    const useImageMotor = hasImageMotorConfigured()
    const mockImageMotor = shouldUseMockImageMotor()
    const preferSports2d = shouldPreferSports2dCycle()
    const referenceRasters = options.referenceRasters ?? []
    const hasReferences = referenceRasters.length > 0
    const outputMode = preferSports2d
      ? 'legacy'
      : (options.outputMode ?? generation.outputMode ?? 'legacy')
    const isCatalogCompositeV1 = !preferSports2d && outputMode === 'catalog_composite_v1'
    const isCatalogCompositeV2 = !preferSports2d && isFootballCatalogComposite(outputMode)
    const isCatalogCompositeTeeV2 = !preferSports2d && isTeeCatalogComposite(outputMode)
    const extraAssets = options.extraAssets ?? generation.extraAssets ?? null
    const hasExtras = hasExtraAssets(extraAssets)

    if (options.resumeAssetPassOnly && extraAssets && hasExtras) {
      await MockupAssetService.applyToCatalogComposite({
        generation,
        extraAssets,
        resumeOnly: true,
      })
      generation.status = 'completed'
      await generation.save()
      return { ideogramWarning: null }
    }

    let mockup3dRaster = options.mockup3dRaster
    if (!mockup3dRaster && hasExtras && (isCatalogCompositeV2 || isCatalogCompositeTeeV2)) {
      const productType =
        generation.productType === 'normal_shirt' || isCatalogCompositeTeeV2
          ? 'normal_shirt'
          : 'football_kit'
      mockup3dRaster = await renderCanonicalMockupGuidePng(productType)
      const relDirGuide = `uploads/generations/${generation.id}/extra-assets`
      const dirGuide = app.makePath('storage', relDirGuide)
      await mkdir(dirGuide, { recursive: true })
      await writeFile(`${dirGuide}/canonical-mockup-guide.png`, mockup3dRaster)
    }
    const isCatalogComposite =
      isCatalogCompositeV1 || isCatalogCompositeV2 || isCatalogCompositeTeeV2
    /** Referência → ciclo V2 (IA) ou local; moldOnly força local. Demo 2D ignora e usa sports. */
    const referenceComposeMode =
      !preferSports2d &&
      !isCatalogComposite &&
      hasReferences &&
      (productionMode === 'sublimation_total' || productionMode === 'chest_print')

    const prompts = buildGenerationPrompts(
      userPrompt,
      generation.style,
      generation.shirtModel,
      palette,
      clientBrief,
      moldPanels,
      productionMode
    )

    if (
      !moldOnly &&
      !useImageMotor &&
      !mockImageMotor &&
      process.env.NODE_ENV === 'production' &&
      !hasReferences
    ) {
      const payload = logAndSanitizeMissingMotor()
      throw new ImageGenerationError(payload.message, payload.statusCode, payload.code)
    }

    if (referenceComposeMode && !referenceRasters[0]) {
      throw new ImageGenerationError('Referência inválida ou não processada.', 422, 'invalid_reference')
    }

    let artPngOut: Buffer
    let jpgBuffer: Buffer
    let mold: Awaited<ReturnType<typeof runSportsGenerationCycle>>['mold'] = null
    let ideogramWarning: string | null = null

    if (isCatalogCompositeV1) {
      const { runCatalogCompositeGenerationCycle } = await import(
        '#lib/catalog_composite_generation_cycle'
      )
      const cycle = await runCatalogCompositeGenerationCycle({
        userPrompt,
        style: generation.style,
        shirtModel: generation.shirtModel,
        palette,
        clientBrief,
        artLayout: options.artLayout ?? generation.artLayout ?? undefined,
        patternBrief: options.patternBrief ?? generation.patternBrief ?? undefined,
        teamNamePlacement: options.teamNamePlacement ?? generation.teamNamePlacement ?? undefined,
        colorMode: options.colorMode ?? clientBrief?.colorMode ?? 'keep_reference',
        mockupBasePng: options.mockup3dRaster!,
        designReferencePng: referenceRasters[0],
        printShopLogoPng: options.printShopLogoRaster!,
        generationId: generation.id,
      })
      generation.enrichedPrompt = cycle.enrichedPrompt
      artPngOut = cycle.artPng
      jpgBuffer = cycle.mockupJpg
      mold = null
      ideogramWarning = cycle.ideogramWarning

      const relDirComposite = `uploads/generations/${generation.id}`
      const dirComposite = app.makePath('storage', relDirComposite)
      await mkdir(dirComposite, { recursive: true })
      await writeFile(`${dirComposite}/catalogo-composito.png`, cycle.artPng)
      await writeFile(`${dirComposite}/motor-raw-composito.png`, cycle.rawPng)
    } else if (isCatalogCompositeV2) {
      const { runCatalogCompositeV2GenerationCycle } = await import(
        '#lib/catalog_composite_generation_cycle_v2'
      )
      const cycle = await runCatalogCompositeV2GenerationCycle({
        userPrompt,
        style: generation.style,
        shirtModel: generation.shirtModel,
        palette,
        clientBrief,
        artLayout: options.artLayout ?? generation.artLayout ?? undefined,
        patternBrief: options.patternBrief ?? generation.patternBrief ?? undefined,
        teamNamePlacement: options.teamNamePlacement ?? generation.teamNamePlacement ?? undefined,
        colorMode: options.colorMode ?? clientBrief?.colorMode ?? 'keep_reference',
        mockupBasePng: mockup3dRaster!,
        designReferencePng: referenceRasters[0],
        generationId: generation.id,
      })
      generation.enrichedPrompt = cycle.enrichedPrompt
      artPngOut = cycle.artPng
      mold = null
      ideogramWarning = cycle.ideogramWarning

      const relDirComposite = `uploads/generations/${generation.id}`
      const dirComposite = app.makePath('storage', relDirComposite)
      await mkdir(dirComposite, { recursive: true })
      await writeFile(`${dirComposite}/motor-raw-composito.png`, cycle.rawPng)
      const split = await persistCatalogCompositeSplitAssets(dirComposite, cycle.rawPng)
      jpgBuffer = split.mockup3dJpeg
    } else if (isCatalogCompositeTeeV2) {
      const { runCatalogCompositeTeeV2GenerationCycle } = await import(
        '#lib/catalog_composite_generation_cycle_tee_v2'
      )
      const cycle = await runCatalogCompositeTeeV2GenerationCycle({
        userPrompt,
        style: generation.style,
        shirtModel: generation.shirtModel,
        palette,
        clientBrief,
        artLayout: options.artLayout ?? generation.artLayout ?? undefined,
        patternBrief: options.patternBrief ?? generation.patternBrief ?? undefined,
        teamNamePlacement: options.teamNamePlacement ?? generation.teamNamePlacement ?? undefined,
        teeReferenceMode:
          options.teeReferenceMode ??
          clientBrief?.teeReferenceMode ??
          'replace_logos',
        colorMode: options.colorMode ?? clientBrief?.colorMode ?? 'keep_reference',
        mockupBasePng: mockup3dRaster!,
        designReferencePng: referenceRasters[0],
        generationId: generation.id,
      })
      generation.enrichedPrompt = cycle.enrichedPrompt
      artPngOut = cycle.artPng
      mold = null
      ideogramWarning = cycle.ideogramWarning

      const relDirComposite = `uploads/generations/${generation.id}`
      const dirComposite = app.makePath('storage', relDirComposite)
      await mkdir(dirComposite, { recursive: true })
      await writeFile(`${dirComposite}/motor-raw-composito.png`, cycle.rawPng)
      const split = await persistCatalogCompositeSplitAssets(dirComposite, cycle.rawPng)
      jpgBuffer = split.mockup3dJpeg
    } else if (referenceComposeMode) {
      const { runReferenceGenerationCycle } = await import('#lib/reference_generation_cycle')
      const cycle = await runReferenceGenerationCycle({
        userPrompt,
        style: generation.style,
        shirtModel: generation.shirtModel,
        palette,
        referencePng: referenceRasters[0],
        productionMode,
        moldPanels,
        clientBrief,
        elementPositions: options.elementPositions,
        moldOnly,
        printShopLogoPng: options.printShopLogoRaster,
        artLayout: options.artLayout ?? generation.artLayout ?? undefined,
        patternBrief: options.patternBrief ?? generation.patternBrief ?? undefined,
        teamNamePlacement: options.teamNamePlacement ?? generation.teamNamePlacement ?? undefined,
        generationId: generation.id,
      })
      generation.enrichedPrompt = cycle.enrichedPrompt
      artPngOut = cycle.artPng
      jpgBuffer = cycle.mockupJpg
      mold = cycle.mold
      ideogramWarning = cycle.ideogramWarning

      const relDir = `uploads/generations/${generation.id}`
      const dir = app.makePath('storage', relDir)
      await mkdir(dir, { recursive: true })
      if (cycle.matrizTexturePng) {
        await writeFile(`${dir}/motor-raw-matriz.png`, cycle.matrizTexturePng)
      }
      await writeFile(`${dir}/motor-raw-mockup.png`, cycle.mockupRawPng)
    } else if (prompts.sportsJersey) {
      const cycle = await runSportsGenerationCycle({
        userPrompt,
        style: generation.style,
        shirtModel: generation.shirtModel,
        palette,
        clientBrief,
        moldPanels,
        moldOnly,
        useImageMotor: !moldOnly && useImageMotor && !mockImageMotor,
        elementPositions: options.elementPositions,
        referenceRasters: options.referenceRasters,
        productionMode,
        printShopLogoPng: options.printShopLogoRaster,
        generationId: generation.id,
      })
      generation.enrichedPrompt = cycle.enrichedPrompt
      generation.brandPalette = cycle.palette
      artPngOut = cycle.displayArtPng
      jpgBuffer = cycle.mockupJpg
      mold = cycle.mold
      ideogramWarning = cycle.ideogramWarning

      if (cycle.motorRawPng) {
        const relDir = `uploads/generations/${generation.id}`
        const dir = app.makePath('storage', relDir)
        await mkdir(dir, { recursive: true })
        await writeFile(`${dir}/motor-raw.png`, cycle.motorRawPng)
      }
    } else {
      generation.enrichedPrompt = prompts.enrichedPrompt

      let artBuffer: Buffer | null = null
      const shouldCallImageMotor = !moldOnly && useImageMotor

      if (shouldCallImageMotor) {
        const artImage = new ArtImageService()
        const result = await artImage.generateArtPng(prompts.ideogramPrompt, palette, {
          sportsJersey: false,
        })
        artBuffer = result.buffer
        await saveMotorIaAuditSnapshot(generation.id, result.buffer, {
          provider: result.provider,
          endpoint:
            result.provider === 'ideogram' ? 'ideogram-v3/generate' : 'images/generations',
        })
      }

      if (!artBuffer) {
        artBuffer = composeChestPrintFlatArt(userPrompt, palette)
      }

      artPngOut = artBuffer
      jpgBuffer = composeMockupJpeg(artBuffer, palette, {
        sportsJersey: false,
        prompt: userPrompt,
        clientBrief,
      })
    }

    const relDir = `uploads/generations/${generation.id}`
    const dir = app.makePath('storage', relDir)
    await mkdir(dir, { recursive: true })

    if ((isCatalogCompositeV2 || isCatalogCompositeTeeV2) && hasExtras && extraAssets) {
      await writeFile(`${dir}/arte.png`, artPngOut)
      await upsertGenerationStep({
        generationId: generation.id,
        stepKey: 'base_composite',
        status: 'completed',
        outputPath: `${relDir}/arte.png`,
      })
      await MockupAssetService.applyToCatalogComposite({
        generation,
        extraAssets,
      })
      artPngOut = await readFile(`${dir}/arte.png`)
      jpgBuffer = await readFile(`${dir}/mockup.jpg`)
    }

    const artPath = `${dir}/arte.png`
    const mockPath = `${dir}/mockup.jpg`
    const matrizPath = `${dir}/matriz.png`

    await writeFile(artPath, artPngOut)
    await writeFile(mockPath, jpgBuffer)

    const skipFake300Dpi = isCatalogCompositeV2 || isCatalogCompositeTeeV2
    if (!skipFake300Dpi) {
      const art300Path = `${dir}/arte-300dpi.png`
      if (isAiOnlyJerseyArt()) {
        await writeFile(art300Path, artPngOut)
      } else {
        const art300 = await sharp(artPngOut)
          .resize({ width: 3600, withoutEnlargement: false })
          .png()
          .toBuffer()
        await writeFile(art300Path, art300)
      }
    }

    generation.artPngPath = `${relDir}/arte.png`
    generation.mockupJpgPath = `${relDir}/mockup.jpg`

    if (mold) {
      await writeFile(matrizPath, mold.previewPng)
      generation.matrizPngPath = `${relDir}/matriz.png`
      generation.matrizPdfPath = null

      for (const panel of mold.panelPrintPngs) {
        await writeFile(`${dir}/painel-${panel.key}-300dpi.png`, panel.buffer)
      }

      await writeGenerationPreviewThumbs({
        absDir: dir,
        generationId: generation.id,
        panelPrintPngs: mold.panelPrintPngs,
        sheetPng: mold.previewPng,
      })
    } else {
      generation.matrizPngPath = null
      generation.matrizPdfPath = null
    }

    if (mold) {
      const jerseyError = validateJerseyProductionReadiness(userPrompt, clientBrief)
      if (jerseyError) {
        throw new ImageGenerationError(jerseyError, 422, 'jersey_fonts_missing')
      }
    }

    generation.status = 'completed'
    await generation.save()

    return { ideogramWarning }
  }

  static async ensureStorageRoot(): Promise<void> {
    await mkdir(app.makePath('storage', 'uploads'), { recursive: true })
  }

  static resolvePath(relative: string): string {
    return app.makePath('storage', relative)
  }
}
