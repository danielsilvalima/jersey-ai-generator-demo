import app from '@adonisjs/core/services/app'
import { createReadStream, createWriteStream } from 'node:fs'
import { access, mkdir, readFile, readdir, stat, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { finished } from 'node:stream/promises'
import archiver from 'archiver'
import sharp from 'sharp'
import ArtGeneration from '#models/art_generation'
import {
  parseGenerationRequest,
  tryParseGenerationRequest,
  type ParsedGenerationRequest,
} from '#lib/generation_request_parser'
import { splitEnrichedPrompt, type ProductionMode } from '#lib/prompt_builder'
import GenerationPipelineService from '#services/generation_pipeline_service'
import ReferenceStorageService from '#services/reference_storage_service'
import {
  ImageGenerationError,
  httpStatusForImageGenerationError,
} from '#services/art_image_service'
import type { MoldPanelKey } from '#lib/mold_template'
import {
  panelThumbRelative,
  sheetThumbRelative,
} from '#lib/preview_thumbs'
import { motorIaRawJpgRelative, motorIaRawPngRelative } from '#lib/motor_ia_audit'
import { CATALOG_COMPOSITE_SPLIT_FILES } from '#lib/catalog_composite_asset_splitter'
import ExtraAssetStorageService from '#services/extra_asset_storage_service'
import MockupAssetService from '#services/mockup_asset_service'
import { resolveOutputModeWithExtras } from '#lib/extra_assets/output_mode'
import { upsertGenerationStep } from '#lib/extra_assets/steps'
import { hasExtraAssets } from '#lib/extra_assets/legacy_adapter'
import { isAdministrador } from '#lib/user_roles'
import { isDemoMockIaEnabled, shouldPreferSports2dCycle } from '#lib/jersey_pipeline_mode'
import type { HttpContext } from '@adonisjs/core/http'
import type User from '#models/user'

const PREVIEW_PANEL_KEYS = new Set<MoldPanelKey>([
  'painel_frente',
  'painel_costas',
  'manga_e',
  'manga_d',
])

const PREVIEW_CACHE = 'private, max-age=86400'

/** Leftover / in-flight package ZIPs on disk. */
const STALE_PACKAGE_ZIP = /^geracao-\d+-\d+\.zip$/i

export default class ArtGenerationsController {
  /** Candidate tmp dirs: build/tmp, project tmp, OS tmp. */
  private packageZipDirs(): string[] {
    return [app.tmpPath(), join(app.tmpPath(), '..', '..', 'tmp'), tmpdir()]
  }

  /** Deletes leftover `geracao-*.zip` older than 15 min (skips keepPath). */
  private async purgeStalePackageZips(keepPath?: string): Promise<void> {
    const maxAgeMs = 15 * 60 * 1000
    const now = Date.now()
    for (const dir of this.packageZipDirs()) {
      try {
        const names = await readdir(dir)
        await Promise.all(
          names
            .filter((name) => STALE_PACKAGE_ZIP.test(name))
            .map(async (name) => {
              const abs = join(dir, name)
              if (keepPath && abs === keepPath) return
              try {
                const st = await stat(abs)
                if (now - st.mtimeMs < maxAgeMs) return
                await unlink(abs)
              } catch {
                /* ignore */
              }
            })
        )
      } catch {
        /* dir missing or not readable */
      }
    }
  }

  /** First writable directory among candidates. */
  private async resolveWritableZipPath(generationId: number): Promise<string> {
    for (const dir of this.packageZipDirs()) {
      try {
        await mkdir(dir, { recursive: true })
        const probe = join(dir, `.write-probe-${process.pid}`)
        await writeFile(probe, '')
        await unlink(probe)
        return join(dir, `geracao-${generationId}-${Date.now()}.zip`)
      } catch {
        /* try next */
      }
    }
    throw new Error('no_writable_tmp')
  }

  private generationPayload(data: ReturnType<ArtGeneration['serialize']>, extra?: Record<string, unknown>) {
    const { visualPrompt } = splitEnrichedPrompt(data.enrichedPrompt ?? '')
    const record = data as Record<string, unknown>
    const mockup =
      data.mockup3dReferenceFile ??
      (record.mockup3DReferenceFile as ArtGeneration['mockup3dReferenceFile']) ??
      null
    return {
      ...data,
      mockup3dReferenceFile: mockup,
      ideogramPrompt: visualPrompt,
      ...extra,
    }
  }

  private motorFailureBody(generation: ArtGeneration, err: ImageGenerationError) {
    return {
      data: {
        error: err.message,
        code: err.code ?? 'image_generation_error',
        generation: this.generationPayload(generation.serialize()),
      },
    }
  }

  /** Admin: any generation. Administrativo: only own. */
  private accessibleGenerationQuery(user: User, id: string | number) {
    const query = ArtGeneration.query().where('id', id)
    if (!isAdministrador(user)) {
      query.where('user_id', user.id)
    }
    return query
  }

  private catalogContext(source: ArtGeneration): {
    productionMode: ProductionMode
    isCatalogComposite: boolean
    moldPanelsForPipeline: NonNullable<ArtGeneration['moldPanels']> | undefined
  } {
    const productionMode: ProductionMode =
      source.productionMode === 'chest_print' || source.productionMode === 'sublimation_total'
        ? source.productionMode
        : source.moldPanels
          ? 'sublimation_total'
          : 'chest_print'
    const isCatalogCompositeV1 = source.outputMode === 'catalog_composite_v1'
    const isCatalogCompositeV2 =
      source.outputMode === 'catalog_composite_v2' || source.outputMode === 'catalog_composite_v3'
    const isCatalogCompositeTeeV2 =
      source.outputMode === 'catalog_composite_tee_v2' ||
      source.outputMode === 'catalog_composite_tee_v3'
    const isCatalogComposite = shouldPreferSports2dCycle()
      ? false
      : isCatalogCompositeV1 || isCatalogCompositeV2 || isCatalogCompositeTeeV2
    const moldPanelsForPipeline =
      productionMode === 'chest_print' || isCatalogComposite
        ? undefined
        : (source.moldPanels ?? undefined)
    return {
      productionMode,
      isCatalogComposite,
      moldPanelsForPipeline,
    }
  }

  private async applyRetryUploads(
    source: ArtGeneration,
    parsed: ParsedGenerationRequest
  ): Promise<boolean> {
    const payload = parsed.payload
    const colorMode =
      payload.colorMode ??
      payload.clientBrief?.colorMode ??
      source.clientBrief?.colorMode ??
      'keep_reference'
    const promptRaw = payload.prompt?.trim() ?? ''
    if (promptRaw.length >= 3) source.prompt = promptRaw
    source.style = payload.style
    source.shirtModel = payload.shirtModel
    source.brandPalette = payload.brandPalette
    source.clientBrief = {
      ...(source.clientBrief ?? {}),
      ...(payload.clientBrief ?? {}),
      colorMode,
      teeReferenceMode:
        payload.teeReferenceMode ??
        payload.clientBrief?.teeReferenceMode ??
        source.clientBrief?.teeReferenceMode,
    }
    if (payload.elementPositions) source.elementPositions = payload.elementPositions
    if (payload.moldOnly !== undefined) source.moldOnly = payload.moldOnly
    await source.save()

    let replacedCatalogFiles = false

    if (parsed.referenceFiles.length > 0) {
      const stored = await ReferenceStorageService.persistUploads(
        source.id,
        parsed.referenceFiles,
        source.brandPalette
      )
      source.brandPalette = colorMode === 'apply_palette' ? stored.palette : payload.brandPalette
      source.referenceFiles = ReferenceStorageService.toStoredMeta(stored.saved)
      await source.save()
      replacedCatalogFiles = true
    }

    if (parsed.printShopLogoFile) {
      const savedLogo = await ReferenceStorageService.persistPrintShopLogo(
        source.id,
        parsed.printShopLogoFile
      )
      if (savedLogo) {
        source.printShopLogoFile = {
          filename: savedLogo.filename,
          relativePath: savedLogo.relativePath,
          mime: savedLogo.mime,
        }
        await source.save()
        replacedCatalogFiles = true
      }
    }

    if (parsed.mockup3dReferenceFile) {
      const savedMockup = await ReferenceStorageService.persistMockup3dReference(
        source.id,
        parsed.mockup3dReferenceFile
      )
      if (savedMockup) {
        source.mockup3dReferenceFile = {
          filename: savedMockup.filename,
          relativePath: savedMockup.relativePath,
          mime: savedMockup.mime,
        }
        await source.save()
        replacedCatalogFiles = true
      }
    }

    if (parsed.extraAssetsClient) {
      source.extraAssets = await ExtraAssetStorageService.mergeClientAssets(
        source.id,
        parsed.extraAssetsClient,
        parsed.extraAssetFiles,
        source.extraAssets
      )
      if (source.extraAssets.assets.length > 0) {
        source.pipelineVersion = 'mockup-assets-v1'
      }
      await source.save()
    }

    return replacedCatalogFiles
  }

  private async loadCatalogRasters(row: ArtGeneration): Promise<{
    referenceRasters: Buffer[]
    printShopLogoRaster: Buffer | undefined
    mockup3dRaster: Buffer | undefined
  }> {
    const loadedRefs = await ReferenceStorageService.loadStoredRasters(row.referenceFiles ?? [])
    const loadedLogo = await ReferenceStorageService.loadStoredFile(row.printShopLogoFile)
    const loadedMockup = await ReferenceStorageService.loadStoredFile(row.mockup3dReferenceFile)
    return {
      referenceRasters: loadedRefs
        .map((r) => r.rasterPng)
        .filter((b): b is Buffer => b !== null),
      printShopLogoRaster: loadedLogo?.rasterPng ?? undefined,
      mockup3dRaster: loadedMockup?.rasterPng ?? undefined,
    }
  }

  private async retryFailedInPlace(
    source: ArtGeneration,
    parsed: ParsedGenerationRequest | null,
    response: HttpContext['response'],
    serialize: HttpContext['serialize']
  ) {
    const replacedCatalogFiles = parsed ? await this.applyRetryUploads(source, parsed) : false
    const { referenceRasters, printShopLogoRaster, mockup3dRaster } =
      await this.loadCatalogRasters(source)

    const { productionMode, isCatalogComposite, moldPanelsForPipeline } = this.catalogContext(source)

    if (
      (productionMode === 'sublimation_total' || isCatalogComposite) &&
      !isCatalogComposite &&
      !source.printShopLogoFile &&
      !isDemoMockIaEnabled()
    ) {
      return response.unprocessableEntity({
        data: {
          error:
            'Logo / estampa da marca é obrigatória na sublimação. Reenvie a geração com printShopLogo.',
          code: 'print_shop_logo_required',
        },
      })
    }

    if (isCatalogComposite && !source.mockup3dReferenceFile && !hasExtraAssets(source.extraAssets)) {
      return response.unprocessableEntity({
        data: {
          error: 'Mockup 3D ausente nesta geração. Não é possível reenviar o modo composto.',
          code: 'mockup3d_required',
        },
      })
    }

    if (isCatalogComposite && !mockup3dRaster && !hasExtraAssets(source.extraAssets)) {
      return response.unprocessableEntity({
        data: {
          error: 'Arquivo do mockup 3D não foi encontrado no disco. Envie o mockup novamente.',
          code: 'mockup3d_required',
        },
      })
    }

    if (isCatalogComposite && referenceRasters.length === 0) {
      return response.unprocessableEntity({
        data: {
          error: 'Referência de design não encontrada no disco. Envie a referência novamente.',
          code: 'reference_required',
        },
      })
    }

    const resumeAssetPassOnly =
      !replacedCatalogFiles &&
      hasExtraAssets(source.extraAssets) &&
      (await MockupAssetService.canResumeAssetPass(source.id))

    source.status = 'processing'
    await source.save()

    const pipeline = new GenerationPipelineService()
    let ideogramWarning: string | null = null
    try {
      const result = await pipeline.process(source, {
        clientBrief: source.clientBrief ?? undefined,
        moldPanels: moldPanelsForPipeline,
        moldOnly: source.moldOnly === true,
        productionMode,
        elementPositions: source.elementPositions ?? undefined,
        referenceRasters,
        printShopLogoRaster,
        mockup3dRaster,
        outputMode: source.outputMode ?? undefined,
        artLayout: source.artLayout ?? undefined,
        patternBrief: source.patternBrief ?? undefined,
        teamNamePlacement: source.teamNamePlacement ?? undefined,
        teeReferenceMode: source.clientBrief?.teeReferenceMode ?? undefined,
        colorMode: source.clientBrief?.colorMode ?? 'keep_reference',
        extraAssets: source.extraAssets,
        resumeAssetPassOnly,
      })
      ideogramWarning = result.ideogramWarning
    } catch (err) {
      source.status = 'failed'
      await source.save()

      const failMsg = err instanceof Error ? err.message : String(err)
      console.error(`[generation ${source.id}] RETRY FAILED:`, failMsg)
      if (err instanceof Error && err.stack) console.error(err.stack)

      if (err instanceof ImageGenerationError) {
        return response.status(httpStatusForImageGenerationError(err)).json(
          this.motorFailureBody(source, err)
        )
      }

      throw err
    }

    await source.refresh()
    const extras = ideogramWarning ? { ideogramWarning } : undefined
    return serialize(this.generationPayload(source.serialize(), extras))
  }

  /**
   * Lista enxuta para Painel / Histórico / Aprovações.
   * Administrador vê todas; administrativo só as próprias.
   * Sempre `{ data: [...] }` — sem enrichedPrompt (payload era demasiado pesado).
   */
  async index({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const query = ArtGeneration.query().orderBy('id', 'desc')
    if (!isAdministrador(user)) {
      query.where('user_id', user.id)
    } else {
      query.preload('user')
    }
    const rows = await query
    return response.ok({
      data: rows.map((r) => ({
        id: r.id,
        prompt: r.prompt,
        status: r.status,
        style: r.style,
        shirtModel: r.shirtModel,
        createdAt: r.createdAt?.toISO?.() ?? r.createdAt,
        updatedAt: r.updatedAt?.toISO?.() ?? r.updatedAt,
        hasPreview: Boolean(r.matrizPngPath || r.artPngPath),
        outputMode: r.outputMode ?? null,
        matrizPngPath: r.matrizPngPath,
        userId: r.userId,
        ownerName: r.user?.fullName ?? null,
        ownerEmail: r.user?.email ?? null,
      })),
    })
  }

  async store({ auth, request, response, serialize }: HttpContext) {
    const user = auth.getUserOrFail()

    const parsed = await parseGenerationRequest(request)

    const { payload, referenceFiles, printShopLogoFile, mockup3dReferenceFile, extraAssetFiles, extraAssetsClient } =
      parsed

    await GenerationPipelineService.ensureStorageRoot()

    const productionMode = payload.productionMode ?? 'sublimation_total'
    const productType = payload.productType ?? 'football_kit'
    let outputMode: string = payload.outputMode ?? 'legacy'
    if (shouldPreferSports2dCycle()) {
      outputMode = 'legacy'
    }
    // normal_shirt + composto V2 → ramo tee (isolado do soccer).
    if (
      !shouldPreferSports2dCycle() &&
      productType === 'normal_shirt' &&
      (outputMode === 'catalog_composite_v2' ||
        outputMode === 'catalog_composite_tee_v2' ||
        outputMode === 'catalog_composite_v3' ||
        outputMode === 'catalog_composite_tee_v3')
    ) {
      outputMode = 'catalog_composite_tee_v2'
    }
    const hasExtras = Boolean(extraAssetsClient?.assets.length)
    if (hasExtras) {
      const resolved = resolveOutputModeWithExtras({
        productType,
        outputMode,
        hasExtras: true,
      })
      outputMode = resolved.outputMode
    }
    const isCatalogCompositeV1 = outputMode === 'catalog_composite_v1'
    const isCatalogCompositeV2 =
      outputMode === 'catalog_composite_v2' || outputMode === 'catalog_composite_v3'
    const isCatalogCompositeTeeV2 =
      outputMode === 'catalog_composite_tee_v2' || outputMode === 'catalog_composite_tee_v3'
    const isCatalogComposite =
      isCatalogCompositeV1 || isCatalogCompositeV2 || isCatalogCompositeTeeV2
    const moldPanelsForPipeline =
      productionMode === 'chest_print' || isCatalogComposite
        ? undefined
        : payload.moldPanels ?? undefined

    if (
      productionMode === 'sublimation_total' &&
      !isCatalogComposite &&
      !printShopLogoFile &&
      !isDemoMockIaEnabled()
    ) {
      return response.unprocessableEntity({
        data: {
          error:
            'Logo / estampa da marca (printShopLogo) é obrigatória na sublimação total — peito direito e costas.',
          code: 'print_shop_logo_required',
        },
      })
    }

    if (isCatalogComposite) {
      if (!referenceFiles.length) {
        return response.unprocessableEntity({
          data: {
            error: `Referência de design (references) é obrigatória no modo ${outputMode}.`,
            code: 'reference_required',
          },
        })
      }
      if (!mockup3dReferenceFile && !hasExtras) {
        return response.unprocessableEntity({
          data: {
            error: `Mockup 3D (mockup3dReference) é obrigatório no modo ${outputMode}.`,
            code: 'mockup3d_required',
          },
        })
      }
      // V1: logo asset fixo. V2/tee: logo asset fixo no ciclo (motor).
    }

    const artLayout = payload.artLayout ?? 'crest_centered'
    const patternBrief = payload.patternBrief?.trim() || null
    const teamNamePlacement = payload.teamNamePlacement ?? 'back'

    const resolvedOutputMode =
      isCatalogCompositeV1
        ? 'catalog_composite_v1'
        : outputMode === 'catalog_composite_tee_v3'
          ? 'catalog_composite_tee_v3'
          : outputMode === 'catalog_composite_v3'
            ? 'catalog_composite_v3'
            : isCatalogCompositeTeeV2
              ? 'catalog_composite_tee_v2'
              : isCatalogCompositeV2
                ? 'catalog_composite_v2'
                : outputMode === 'legacy'
                  ? 'legacy'
                  : null

    // Prompt pode vir vazio (campo oculto no front). Composto: default; legado: ainda exige ≥3 chars.
    const promptRaw = payload.prompt?.trim() ?? ''
    const DEFAULT_COMPOSITE_PROMPT =
      productType === 'normal_shirt'
        ? 'Apply design reference on normal t-shirt 3D mockup with selected collar; 2D panels pattern-only.'
        : 'Apply design reference on football kit 3D mockup with selected collar; 2D panels pattern-only.'
    let resolvedPrompt = promptRaw
    if (isCatalogComposite) {
      if (resolvedPrompt.length < 3) resolvedPrompt = DEFAULT_COMPOSITE_PROMPT
    } else if (resolvedPrompt.length < 3) {
      return response.unprocessableEntity({
        data: {
          error: 'The prompt field must have at least 3 characters',
          code: 'prompt_required',
        },
      })
    }

    const teeReferenceMode =
      payload.teeReferenceMode ??
      payload.clientBrief?.teeReferenceMode ??
      'replace_logos'
    const colorMode =
      payload.colorMode ?? payload.clientBrief?.colorMode ?? 'keep_reference'

    const resolvedClientBrief =
      productType === 'normal_shirt'
        ? {
            productionNotes: payload.clientBrief?.productionNotes?.trim() || undefined,
            teeReferenceMode,
            colorMode,
          }
        : {
            ...(payload.clientBrief ?? {}),
            colorMode,
          }

    const generation = await ArtGeneration.create({
      userId: user.id,
      prompt: resolvedPrompt,
      style: payload.style,
      shirtModel: payload.shirtModel,
      brandPalette: payload.brandPalette,
      clientBrief: resolvedClientBrief,
      elementPositions: payload.elementPositions ?? null,
      moldPanels: moldPanelsForPipeline ?? null,
      moldOnly: payload.moldOnly ?? false,
      artLayout,
      patternBrief,
      teamNamePlacement,
      outputMode: resolvedOutputMode,
      productType,
      productionMode,
      pipelineVersion: hasExtras ? 'mockup-assets-v1' : null,
      extraAssets: null,
      referenceFiles: null,
      printShopLogoFile: null,
      mockup3dReferenceFile: null,
      status: 'processing',
    })

    let palette = payload.brandPalette
    let referenceRasters: Buffer[] = []
    let printShopLogoRaster: Buffer | undefined
    let mockup3dRaster: Buffer | undefined

    if (referenceFiles.length > 0) {
      const stored = await ReferenceStorageService.persistUploads(
        generation.id,
        referenceFiles,
        palette
      )
      // keep_reference: não misturar cores extraídas da logo (evita paleta residual no DB/prompt).
      palette = colorMode === 'apply_palette' ? stored.palette : payload.brandPalette
      generation.brandPalette = palette
      generation.referenceFiles = ReferenceStorageService.toStoredMeta(stored.saved)
      referenceRasters = stored.saved
        .map((r) => r.rasterPng)
        .filter((b): b is Buffer => b !== null)
      await generation.save()
    }

    if (printShopLogoFile) {
      const savedLogo = await ReferenceStorageService.persistPrintShopLogo(
        generation.id,
        printShopLogoFile
      )
      if (savedLogo) {
        generation.printShopLogoFile = {
          filename: isCatalogCompositeV1 ? 'logo.jpeg' : savedLogo.filename,
          relativePath: savedLogo.relativePath,
          mime: savedLogo.mime,
        }
        printShopLogoRaster = savedLogo.rasterPng ?? undefined
        await generation.save()
      }
    }

    if (mockup3dReferenceFile) {
      const savedMockup = await ReferenceStorageService.persistMockup3dReference(
        generation.id,
        mockup3dReferenceFile
      )
      if (savedMockup) {
        generation.mockup3dReferenceFile = {
          filename: savedMockup.filename,
          relativePath: savedMockup.relativePath,
          mime: savedMockup.mime,
        }
        mockup3dRaster = savedMockup.rasterPng ?? undefined
        await generation.save()
      }
    }

    if (extraAssetsClient) {
      const storedExtras = await ExtraAssetStorageService.persistClientAssets(
        generation.id,
        extraAssetsClient,
        extraAssetFiles
      )
      generation.extraAssets = storedExtras
      await generation.save()
      await upsertGenerationStep({
        generationId: generation.id,
        stepKey: 'ingest_assets',
        status: 'completed',
        metadata: { count: storedExtras.assets.length },
      })
    }

    const pipeline = new GenerationPipelineService()
    let ideogramWarning: string | null = null
    const effectiveMoldOnly = payload.moldOnly === true
    try {
      const result = await pipeline.process(generation, {
        clientBrief: resolvedClientBrief,
        moldPanels: moldPanelsForPipeline,
        moldOnly: effectiveMoldOnly,
        productionMode,
        elementPositions: payload.elementPositions,
        referenceRasters,
        printShopLogoRaster,
        mockup3dRaster,
        outputMode: generation.outputMode ?? undefined,
        artLayout,
        patternBrief: patternBrief ?? undefined,
        teamNamePlacement,
        teeReferenceMode:
          productType === 'normal_shirt' ? teeReferenceMode : undefined,
        colorMode,
        extraAssets: generation.extraAssets,
      })
      ideogramWarning = result.ideogramWarning
    } catch (err) {
      generation.status = 'failed'
      await generation.save()

      const failMsg = err instanceof Error ? err.message : String(err)
      console.error(`[generation ${generation.id}] FAILED:`, failMsg)
      if (err instanceof Error && err.stack) console.error(err.stack)

      if (err instanceof ImageGenerationError) {
        return response.status(httpStatusForImageGenerationError(err)).json(
          this.motorFailureBody(generation, err)
        )
      }

      throw err
    }

    await generation.refresh()
    const data = generation.serialize()
    const extras = ideogramWarning ? { ideogramWarning } : undefined
    return serialize(this.generationPayload(data, extras))
  }

  async show({ auth, params, serialize }: HttpContext) {
    const user = auth.getUserOrFail()
    const row = await this.accessibleGenerationQuery(user, params.id).firstOrFail()
    return serialize(this.generationPayload(row.serialize()))
  }

  async regenerate({ auth, params, request, response, serialize }: HttpContext) {
    const user = auth.getUserOrFail()
    const source = await this.accessibleGenerationQuery(user, params.id).firstOrFail()

    if (source.status === 'processing') {
      return response.badRequest({
        data: { error: 'Aguarde a geração atual terminar antes de criar uma nova versão.' },
      })
    }

    await GenerationPipelineService.ensureStorageRoot()

    const parsed = await tryParseGenerationRequest(request)

    if (source.status === 'failed') {
      return this.retryFailedInPlace(source, parsed, response, serialize)
    }

    const { productionMode, isCatalogComposite, moldPanelsForPipeline } = this.catalogContext(source)

    if (
      (productionMode === 'sublimation_total' || isCatalogComposite) &&
      !isCatalogComposite &&
      !source.printShopLogoFile &&
      !isDemoMockIaEnabled()
    ) {
      return response.unprocessableEntity({
        data: {
          error:
            'Logo / estampa da marca é obrigatória na sublimação. Reenvie a geração com printShopLogo.',
          code: 'print_shop_logo_required',
        },
      })
    }

    if (isCatalogComposite && !source.mockup3dReferenceFile && !hasExtraAssets(source.extraAssets)) {
      return response.unprocessableEntity({
        data: {
          error: 'Mockup 3D ausente nesta geração. Não é possível regenerar o modo composto.',
          code: 'mockup3d_required',
        },
      })
    }

    const generation = await ArtGeneration.create({
      userId: user.id,
      prompt: source.prompt,
      style: source.style,
      shirtModel: source.shirtModel,
      brandPalette: source.brandPalette,
      clientBrief: source.clientBrief,
      elementPositions: source.elementPositions,
      moldPanels: moldPanelsForPipeline ?? null,
      moldOnly: source.moldOnly ?? false,
      artLayout: source.artLayout ?? 'crest_centered',
      patternBrief: source.patternBrief ?? null,
      teamNamePlacement: source.teamNamePlacement ?? 'back',
      outputMode: source.outputMode ?? null,
      productType: source.productType ?? null,
      productionMode: source.productionMode ?? productionMode,
      pipelineVersion: source.pipelineVersion ?? null,
      extraAssets: null,
      referenceFiles: null,
      printShopLogoFile: null,
      mockup3dReferenceFile: null,
      status: 'processing',
    })

    const storedRefs = source.referenceFiles ?? []

    if (storedRefs.length > 0) {
      const cloned = await ReferenceStorageService.cloneStoredReferences(
        generation.id,
        storedRefs
      )
      generation.referenceFiles = ReferenceStorageService.toStoredMeta(cloned)
      await generation.save()
    }

    const clonedLogo = await ReferenceStorageService.clonePrintShopLogo(
      generation.id,
      source.printShopLogoFile
    )
    if (clonedLogo) {
      generation.printShopLogoFile = {
        filename: clonedLogo.filename,
        relativePath: clonedLogo.relativePath,
        mime: clonedLogo.mime,
      }
      await generation.save()
    }

    const clonedMockup = await ReferenceStorageService.cloneMockup3dReference(
      generation.id,
      source.mockup3dReferenceFile
    )
    if (clonedMockup) {
      generation.mockup3dReferenceFile = {
        filename: clonedMockup.filename,
        relativePath: clonedMockup.relativePath,
        mime: clonedMockup.mime,
      }
      await generation.save()
    }

    if (hasExtraAssets(source.extraAssets) && source.extraAssets) {
      generation.extraAssets = await ExtraAssetStorageService.cloneDocument(
        generation.id,
        source.extraAssets
      )
      await generation.save()
    }

    if (parsed) {
      await this.applyRetryUploads(generation, parsed)
    }
    await generation.refresh()
    const { referenceRasters, printShopLogoRaster, mockup3dRaster } =
      await this.loadCatalogRasters(generation)

    if (isCatalogComposite && referenceRasters.length === 0) {
      generation.status = 'failed'
      await generation.save()
      return response.unprocessableEntity({
        data: {
          error: 'Referência de design não encontrada no disco. Envie a referência novamente.',
          code: 'reference_required',
        },
      })
    }

    if (isCatalogComposite && !mockup3dRaster && !hasExtraAssets(generation.extraAssets)) {
      generation.status = 'failed'
      await generation.save()
      return response.unprocessableEntity({
        data: {
          error: 'Arquivo do mockup 3D não foi encontrado no disco. Envie o mockup novamente.',
          code: 'mockup3d_required',
        },
      })
    }

    const pipeline = new GenerationPipelineService()
    let ideogramWarning: string | null = null
    const effectiveMoldOnly = generation.moldOnly === true

    try {
      const result = await pipeline.process(generation, {
        clientBrief: generation.clientBrief ?? source.clientBrief ?? undefined,
        moldPanels: moldPanelsForPipeline,
        moldOnly: effectiveMoldOnly,
        productionMode,
        elementPositions: generation.elementPositions ?? source.elementPositions ?? undefined,
        referenceRasters,
        printShopLogoRaster,
        mockup3dRaster,
        outputMode: generation.outputMode ?? undefined,
        artLayout: generation.artLayout ?? undefined,
        patternBrief: generation.patternBrief ?? undefined,
        teamNamePlacement: generation.teamNamePlacement ?? undefined,
        teeReferenceMode: generation.clientBrief?.teeReferenceMode ?? source.clientBrief?.teeReferenceMode ?? undefined,
        colorMode: generation.clientBrief?.colorMode ?? source.clientBrief?.colorMode ?? 'keep_reference',
        extraAssets: generation.extraAssets,
      })
      ideogramWarning = result.ideogramWarning
    } catch (err) {
      generation.status = 'failed'
      await generation.save()

      const failMsg = err instanceof Error ? err.message : String(err)
      console.error(`[generation ${generation.id}] FAILED:`, failMsg)
      if (err instanceof Error && err.stack) console.error(err.stack)

      if (err instanceof ImageGenerationError) {
        return response.status(httpStatusForImageGenerationError(err)).json(
          this.motorFailureBody(generation, err)
        )
      }

      throw err
    }

    await generation.refresh()
    const data = generation.serialize()
    const extras = ideogramWarning ? { ideogramWarning } : undefined
    return serialize(this.generationPayload(data, extras))
  }

  async approve({ auth, params, response, serialize }: HttpContext) {
    const user = auth.getUserOrFail()
    const row = await this.accessibleGenerationQuery(user, params.id).firstOrFail()

    if (row.status !== 'completed') {
      return response.badRequest({ data: { error: 'Apenas gerações concluídas podem ser aprovadas.' } })
    }

    row.status = 'approved'
    await row.save()
    return serialize(this.generationPayload(row.serialize()))
  }

  async download({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const row = await this.accessibleGenerationQuery(user, params.id).firstOrFail()

    if (row.status !== 'approved') {
      return response.badRequest({ data: { error: 'Aprove a arte antes de baixar o pacote.' } })
    }

    if (!row.artPngPath) {
      return response.notFound({ data: { error: 'Arquivo de arte não encontrado no servidor.' } })
    }

    const pngAbs = GenerationPipelineService.resolvePath(row.artPngPath)
    try {
      await access(pngAbs)
    } catch {
      return response.notFound({
        data: {
          error:
            'Arquivo de arte ausente no disco (storage). Gere novamente ou restaure uploads no servidor.',
        },
      })
    }

    // Build ZIP on disk first (Apache/proxy needs Content-Length; pure stream hangs).
    void this.purgeStalePackageZips()

    let zipPath: string
    try {
      zipPath = await this.resolveWritableZipPath(row.id)
    } catch (err) {
      console.error(`[generation ${row.id}] ZIP tmp unavailable:`, err)
      return response.internalServerError({
        data: { error: 'Falha ao montar o ZIP do pacote.' },
      })
    }

    const output = createWriteStream(zipPath)
    // PNGs already compressed — store avoids multi-minute deflate on large packs.
    const archive = archiver('zip', { zlib: { level: 0 }, store: true })

    const archiveFailed = new Promise<never>((_, reject) => {
      archive.on('error', reject)
      output.on('error', reject)
    })

    archive.pipe(output)
    archive.append(createReadStream(pngAbs), { name: 'arte.png' })

    if (row.mockupJpgPath) {
      const jpgAbs = GenerationPipelineService.resolvePath(row.mockupJpgPath)
      try {
        await access(jpgAbs)
        const mockStat = await readFile(jpgAbs)
        if (mockStat.length > 1024) {
          archive.append(createReadStream(jpgAbs), { name: 'mockup.jpg' })
        }
      } catch {
        /* mockup ausente */
      }
    }

    const genDirRel = `uploads/generations/${row.id}`
    const genDirAbs = GenerationPipelineService.resolvePath(genDirRel)

    const optionalFiles: Array<{ abs: string; name: string }> = [
      { abs: `${genDirAbs}/ia-resposta-bruta.jpg`, name: 'ia-resposta-bruta.jpg' },
      { abs: `${genDirAbs}/${CATALOG_COMPOSITE_SPLIT_FILES.mockup3d}`, name: CATALOG_COMPOSITE_SPLIT_FILES.mockup3d },
      { abs: `${genDirAbs}/${CATALOG_COMPOSITE_SPLIT_FILES.front}`, name: CATALOG_COMPOSITE_SPLIT_FILES.front },
      { abs: `${genDirAbs}/${CATALOG_COMPOSITE_SPLIT_FILES.back}`, name: CATALOG_COMPOSITE_SPLIT_FILES.back },
      { abs: `${genDirAbs}/${CATALOG_COMPOSITE_SPLIT_FILES.sleeveLeft}`, name: CATALOG_COMPOSITE_SPLIT_FILES.sleeveLeft },
      { abs: `${genDirAbs}/${CATALOG_COMPOSITE_SPLIT_FILES.sleeveRight}`, name: CATALOG_COMPOSITE_SPLIT_FILES.sleeveRight },
    ]

    if (row.matrizPngPath) {
      optionalFiles.push({
        abs: GenerationPipelineService.resolvePath(row.matrizPngPath),
        name: 'matriz-preview.png',
      })
    }

    for (const file of optionalFiles) {
      try {
        await access(file.abs)
        archive.append(createReadStream(file.abs), { name: file.name })
      } catch {
        /* opcional */
      }
    }

    try {
      const files = await readdir(genDirAbs)
      for (const name of files) {
        if (/^painel-.+-300dpi\.png$/i.test(name)) {
          archive.append(createReadStream(`${genDirAbs}/${name}`), { name })
        }
      }
    } catch {
      /* diretório ausente */
    }

    try {
      await Promise.race([archive.finalize().then(() => finished(output)), archiveFailed])
    } catch (err) {
      console.error(`[generation ${row.id}] ZIP package failed:`, err)
      await unlink(zipPath).catch(() => undefined)
      return response.internalServerError({
        data: { error: 'Falha ao montar o ZIP do pacote.' },
      })
    }

    response.header('Content-Type', 'application/zip')
    response.header('Content-Disposition', `attachment; filename="pacote-geracao-${row.id}.zip"`)
    response.onFinish(() => {
      void unlink(zipPath).catch(() => undefined)
      void this.purgeStalePackageZips()
    })
    return response.download(zipPath, false)
  }

  async previewArt({ auth, params, response }: HttpContext) {
    return this.previewFile(auth, params, response, 'art')
  }

  async previewExtraAsset({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const row = await this.accessibleGenerationQuery(user, params.id).firstOrFail()
    const assetId = String(params.assetId ?? '')
    const asset = row.extraAssets?.assets.find((item) => item.id === assetId)
    if (!asset) {
      return response.notFound({ data: { error: 'Asset extra não encontrado.' } })
    }
    const abs = GenerationPipelineService.resolvePath(asset.file.relativePath)
    try {
      await access(abs)
    } catch {
      return response.notFound({ data: { error: 'Arquivo do asset extra indisponível.' } })
    }
    const buf = await readFile(abs)
    const thumb = await sharp(buf).resize({ width: 512, withoutEnlargement: true }).png().toBuffer()
    response.header('Content-Type', 'image/png')
    response.header('Cache-Control', 'private, max-age=120')
    return response.send(thumb)
  }

  async previewInputReference({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const row = await this.accessibleGenerationQuery(user, params.id).firstOrFail()
    const index = Number(params.index)
    if (!Number.isInteger(index) || index < 0) {
      return response.badRequest({ data: { error: 'Índice de referência inválido.' } })
    }
    const stored = row.referenceFiles?.[index]
    if (!stored) {
      return response.notFound({ data: { error: 'Referência não encontrada neste pedido.' } })
    }
    return this.sendStoredInputThumb(stored.relativePath, response)
  }

  async previewInputMockup3d({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const row = await this.accessibleGenerationQuery(user, params.id).firstOrFail()
    if (!row.mockup3dReferenceFile) {
      return response.notFound({ data: { error: 'Mockup 3D de entrada não encontrado neste pedido.' } })
    }
    return this.sendStoredInputThumb(row.mockup3dReferenceFile.relativePath, response)
  }

  private async sendStoredInputThumb(relativePath: string, response: HttpContext['response']) {
    const abs = GenerationPipelineService.resolvePath(relativePath)
    try {
      await access(abs)
    } catch {
      return response.notFound({ data: { error: 'Arquivo de entrada indisponível no disco.' } })
    }
    const buf = await readFile(abs)
    try {
      const thumb = await sharp(buf).rotate().resize({ width: 512, withoutEnlargement: true }).png().toBuffer()
      response.header('Content-Type', 'image/png')
      response.header('Cache-Control', 'private, max-age=120')
      return response.send(thumb)
    } catch {
      return response.notFound({ data: { error: 'Não foi possível gerar a prévia deste arquivo.' } })
    }
  }

  async previewMockup({ auth, params, response }: HttpContext) {
    return this.previewFile(auth, params, response, 'mockup')
  }

  async previewMatriz({ auth, params, response }: HttpContext) {
    return this.previewFile(auth, params, response, 'matriz')
  }

  /**
   * Folha única JPEG leve para lista do histórico.
   * Gera sob demanda a partir de matriz.png se o thumb ainda não existir (gerações antigas).
   */
  async previewThumb({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const row = await this.accessibleGenerationQuery(user, params.id).firstOrFail()

    const thumbRel = sheetThumbRelative(row.id)
    const thumbAbs = GenerationPipelineService.resolvePath(thumbRel)

    try {
      await access(thumbAbs)
      const body = await readFile(thumbAbs)
      response.header('Content-Type', 'image/jpeg')
      response.header('Cache-Control', PREVIEW_CACHE)
      return response.send(body)
    } catch {
      /* build lazily */
    }

    if (!row.matrizPngPath && !row.artPngPath) {
      return response.notFound({ data: { error: 'Prévia indisponível.' } })
    }

    const candidates = [
      row.matrizPngPath,
      row.artPngPath,
      `uploads/generations/${row.id}/catalogo-composito.png`,
      `uploads/generations/${row.id}/ia-resposta-bruta.png`,
      `uploads/generations/${row.id}/ia-resposta-bruta.jpg`,
    ].filter((v): v is string => Boolean(v))

    let sourceAbs: string | null = null
    for (const rel of candidates) {
      const abs = GenerationPipelineService.resolvePath(rel)
      try {
        await access(abs)
        sourceAbs = abs
        break
      } catch {
        /* try next */
      }
    }

    if (!sourceAbs) {
      return response.notFound({ data: { error: 'Prévia indisponível.' } })
    }

    const jpeg = await sharp(await readFile(sourceAbs))
      .rotate()
      .resize({ width: 960, height: 960, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 72, mozjpeg: true })
      .toBuffer()

    await mkdir(GenerationPipelineService.resolvePath(`uploads/generations/${row.id}/preview`), {
      recursive: true,
    })
    await writeFile(thumbAbs, jpeg)

    response.header('Content-Type', 'image/jpeg')
    response.header('Cache-Control', PREVIEW_CACHE)
    return response.send(jpeg)
  }

  /** Resposta 100% bruta do motor de imagem (antes do pós-processo do backend). */
  async previewMotorRaw({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const row = await this.accessibleGenerationQuery(user, params.id).firstOrFail()

    const variant = String(request.input('variant', 'jpg')).toLowerCase()
    const rel = variant === 'png' ? motorIaRawPngRelative(row.id) : motorIaRawJpgRelative(row.id)
    const abs = GenerationPipelineService.resolvePath(rel)

    try {
      await access(abs)
    } catch {
      return response.notFound({
        data: { error: 'Resposta bruta da IA indisponível (geração sem motor ou arquivo antigo).' },
      })
    }

    const body = await readFile(abs)
    response.header('Content-Type', variant === 'png' ? 'image/png' : 'image/jpeg')
    response.header('Cache-Control', PREVIEW_CACHE)
    return response.send(body)
  }

  async previewPanel({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const panelKey = String(params.panelKey ?? '') as MoldPanelKey
    if (!PREVIEW_PANEL_KEYS.has(panelKey)) {
      return response.badRequest({ data: { error: 'Painel inválido.' } })
    }

    const row = await this.accessibleGenerationQuery(user, params.id).firstOrFail()

    const variant = String(request.input('variant', 'thumb')).toLowerCase()
    const wantFull = variant === 'full' || variant === '300dpi'

    if (!wantFull) {
      const thumbRel = panelThumbRelative(row.id, panelKey)
      const thumbAbs = GenerationPipelineService.resolvePath(thumbRel)
      try {
        await access(thumbAbs)
        const body = await readFile(thumbAbs)
        response.header('Content-Type', 'image/jpeg')
        response.header('Cache-Control', PREVIEW_CACHE)
        return response.send(body)
      } catch {
        /* lazy from 300dpi */
      }

      const dpiRel = `uploads/generations/${row.id}/painel-${panelKey}-300dpi.png`
      const dpiAbs = GenerationPipelineService.resolvePath(dpiRel)
      try {
        await access(dpiAbs)
      } catch {
        return response.notFound({ data: { error: 'Painel indisponível.' } })
      }

      const jpeg = await sharp(await readFile(dpiAbs))
        .rotate()
        .resize({ width: 720, height: 720, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 72, mozjpeg: true })
        .toBuffer()

      await mkdir(GenerationPipelineService.resolvePath(`uploads/generations/${row.id}/preview`), {
        recursive: true,
      })
      await writeFile(thumbAbs, jpeg)

      response.header('Content-Type', 'image/jpeg')
      response.header('Cache-Control', PREVIEW_CACHE)
      return response.send(jpeg)
    }

    const rel = `uploads/generations/${row.id}/painel-${panelKey}-300dpi.png`
    const abs = GenerationPipelineService.resolvePath(rel)

    try {
      await access(abs)
    } catch {
      return response.notFound({ data: { error: 'Painel indisponível.' } })
    }

    const body = await readFile(abs)
    response.header('Content-Type', 'image/png')
    response.header('Cache-Control', PREVIEW_CACHE)
    return response.send(body)
  }

  private async previewFile(
    auth: HttpContext['auth'],
    params: HttpContext['params'],
    response: HttpContext['response'],
    kind: 'art' | 'mockup' | 'matriz'
  ) {
    const user = auth.getUserOrFail()
    const row = await this.accessibleGenerationQuery(user, params.id).firstOrFail()

    const rel =
      kind === 'art'
        ? row.artPngPath
        : kind === 'mockup'
          ? row.mockupJpgPath
          : row.matrizPngPath
    if (!rel) {
      return response.notFound({ data: { error: 'Arquivo indisponível.' } })
    }

    const abs = GenerationPipelineService.resolvePath(rel)
    const body = await readFile(abs)
    const contentType = kind === 'mockup' ? 'image/jpeg' : 'image/png'
    response.header('Content-Type', contentType)
    response.header('Cache-Control', PREVIEW_CACHE)
    return response.send(body)
  }
}
