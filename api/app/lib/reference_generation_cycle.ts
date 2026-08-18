import type { BrandPalette } from '#models/art_generation'
import { composeChestPrintFlatArt } from '#lib/flat_art_composer'
import { composeFourPanelSheetFromReference, normalizeFourPanelSheet } from '#lib/four_panel_layout'
import { hasImageMotorConfigured } from '#lib/image_motor_config'
import { composeSublimationMold, type MatrizComposeResult } from '#lib/matriz_composer'
import { isAiOnlyJerseyArt } from '#lib/jersey_pipeline_mode'
// import { composeMockupJpeg } from '#lib/mockup_composer' // V2: mockup desativado temporariamente
import type { MoldPanelsConfig } from '#lib/mold_template'
import type { ClientBrief, ProductionMode } from '#lib/prompt_builder'
import {
  buildReferenceAiVisualPrompt,
  buildReferenceEnrichedPrompt,
} from '#lib/reference_prompt_builder'
import { applyReferenceToChestPrintPng, type ElementPositions } from '#lib/reference_overlay'
import ArtImageService, { ImageGenerationError } from '#services/art_image_service'
import { saveMotorIaAuditSnapshot } from '#lib/motor_ia_audit'

export type ReferenceCycleInput = {
  userPrompt: string
  style: string
  shirtModel: string
  palette: BrandPalette
  referencePng: Buffer
  productionMode: ProductionMode
  moldPanels?: MoldPanelsConfig
  clientBrief?: ClientBrief
  elementPositions?: ElementPositions
  /** true = composição local (V1); false = Criativo/IA (V2) quando motor disponível */
  moldOnly?: boolean
  /** Logo da estamparia — enviada ao motor (2ª imagem) + instruções no prompt */
  printShopLogoPng?: Buffer
  /** crest_centered | all_over_pattern */
  artLayout?: string
  /** Descrição textual do padrão */
  patternBrief?: string
  /** front | back | both */
  teamNamePlacement?: string
  /** Grava ia-resposta-bruta antes do pós-processo */
  generationId?: number
}

export type ReferenceCycleResult = {
  enrichedPrompt: string
  /** Folha / arte agregada (compat). */
  artPng: Buffer
  /** Placeholder — mockup desativado na V2 por enquanto. */
  mockupJpg: Buffer
  mockupRawPng: Buffer
  matrizTexturePng: Buffer | null
  /** Contém panelPrintPngs: frente, costas, manga_e, manga_d */
  mold: MatrizComposeResult | null
  ideogramWarning: string | null
}

/** JPEG 1×1 mínimo — só para não quebrar gravação de mockupJpgPath enquanto mockup está off. */
const PLACEHOLDER_MOCKUP_JPG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKSwoKAs2RD84MTwrISEsNDk4LzBHLi0tLf/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGfAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAQUCf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQMBAT8Bf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQIBAT8Bf//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEABj8Cf//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAT8hf//Z',
  'base64'
)

function panelsOnlyMoldConfig(moldPanels?: MoldPanelsConfig): MoldPanelsConfig {
  return {
    painel_frente: moldPanels?.painel_frente !== false,
    painel_costas: moldPanels?.painel_costas !== false,
    manga_e: moldPanels?.manga_e !== false,
    manga_d: moldPanels?.manga_d !== false,
    painel_gola: false,
    calcao_f: false,
    calcao_c: false,
  }
}

async function composePanelsMold(
  sheetPng: Buffer,
  input: ReferenceCycleInput
): Promise<MatrizComposeResult> {
  return composeSublimationMold(sheetPng, input.palette, {
    prompt: input.userPrompt,
    clientBrief: input.clientBrief,
    style: input.style,
    moldPanels: panelsOnlyMoldConfig(input.moldPanels),
    // [LOCAL-OFF] kitOverlay 'typography' aplicava TTF local nas costas.
    // kitOverlay: 'typography',
    kitOverlay: isAiOnlyJerseyArt() ? 'none' : 'typography',
    fourPanelLayout: true,
    compactPreview: true,
    printShopLogoPng: input.printShopLogoPng,
    artLayout: input.artLayout,
    referencePng: input.referencePng,
    teamNamePlacement: input.teamNamePlacement,
  })
}

async function runLocalSublimationCycle(
  input: ReferenceCycleInput,
  mode: 'local' | 'ai'
): Promise<ReferenceCycleResult> {
  const {
    userPrompt,
    style,
    shirtModel,
    palette,
    referencePng,
    productionMode,
    clientBrief,
    elementPositions,
  } = input

  const { enrichedPrompt } = buildReferenceEnrichedPrompt(
    userPrompt,
    style,
    shirtModel,
    palette,
    productionMode,
    {
      mode,
      clientBrief,
      elementPositions,
      hasPrintShopLogo: Boolean(input.printShopLogoPng),
      artLayout: input.artLayout,
      patternBrief: input.patternBrief,
      teamNamePlacement: input.teamNamePlacement,
    }
  )

  const sheetPng = await composeFourPanelSheetFromReference(referencePng, palette, {
    prompt: userPrompt,
    clientBrief,
    elementPositions,
  })

  const mold = await composePanelsMold(sheetPng, input)

  // Mockup desativado (V2) — placeholder para o pipeline gravar mockup.jpg
  // const mockupJpg = composeMockupJpeg(sheetPng, palette, { ... })
  const mockupJpg = PLACEHOLDER_MOCKUP_JPG

  return {
    enrichedPrompt,
    artPng: sheetPng,
    mockupJpg,
    mockupRawPng: sheetPng,
    matrizTexturePng: null,
    mold,
    ideogramWarning: null,
  }
}

/**
 * V2 — referência + IA → normaliza → 4 painéis (frente, costas, manga E, manga D).
 * Mockup desativado temporariamente.
 */
async function runAiSublimationCycle(input: ReferenceCycleInput): Promise<ReferenceCycleResult> {
  const {
    userPrompt,
    style,
    shirtModel,
    palette,
    referencePng,
    productionMode,
    clientBrief,
    elementPositions,
  } = input
  const logoHandledLocally = isAiOnlyJerseyArt()
  const printShopLogoForMotor = logoHandledLocally ? undefined : input.printShopLogoPng
  const shouldPromptMotorForLogo = Boolean(printShopLogoForMotor)

  const visualPrompt = buildReferenceAiVisualPrompt({
    userPrompt,
    style,
    shirtModel,
    palette,
    productionMode,
    clientBrief,
    elementPositions,
    hasPrintShopLogo: shouldPromptMotorForLogo,
    artLayout: input.artLayout,
    patternBrief: input.patternBrief,
    teamNamePlacement: input.teamNamePlacement,
  })

  const { enrichedPrompt } = buildReferenceEnrichedPrompt(
    userPrompt,
    style,
    shirtModel,
    palette,
    productionMode,
    {
      mode: 'ai',
      clientBrief,
      elementPositions,
      visualPrompt,
      hasPrintShopLogo: Boolean(input.printShopLogoPng),
      artLayout: input.artLayout,
      patternBrief: input.patternBrief,
      teamNamePlacement: input.teamNamePlacement,
    }
  )

  try {
    const artImage = new ArtImageService()
    const generated = await artImage.generateMockupFromReference(
      referencePng,
      visualPrompt,
      palette,
      { printShopLogoPng: printShopLogoForMotor }
    )

    if (input.generationId) {
      await saveMotorIaAuditSnapshot(input.generationId, generated.buffer, {
        provider: generated.provider,
        endpoint: generated.provider === 'ideogram' ? 'ideogram-v3/generate' : 'images/edits',
      })
    }

    let sheetPng = generated.buffer
    // [LOCAL-OFF] normalizeFourPanelSheet injetava frente/mangas locais — em IA-only usa saída bruta da IA.
    if (!isAiOnlyJerseyArt()) {
      try {
        sheetPng = await normalizeFourPanelSheet(generated.buffer, palette, {
          referencePng,
          elementPositions,
        })
      } catch {
        // Keep raw motor output if panel detection fails.
      }
    }

    const mold = await composePanelsMold(sheetPng, input)

    // Mockup desativado (V2)
    // const mockupJpg = composeMockupJpeg(sheetPng, palette, { ... })
    const mockupJpg = PLACEHOLDER_MOCKUP_JPG

    return {
      enrichedPrompt,
      artPng: sheetPng,
      mockupJpg,
      mockupRawPng: generated.buffer,
      matrizTexturePng: generated.buffer,
      mold,
      ideogramWarning: null,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    // [LOCAL-OFF] Sem fallback para composição local em modo IA-only.
    if (isAiOnlyJerseyArt()) {
      if (err instanceof ImageGenerationError) throw err
      throw new ImageGenerationError(
        `Motor de imagem falhou: ${message}`,
        502,
        'image_motor_failed'
      )
    }
    const fallback = await runLocalSublimationCycle(input, 'local')
    return {
      ...fallback,
      enrichedPrompt: [
        enrichedPrompt,
        '',
        `[V2 fallback → composição local] Motor falhou: ${message}`,
      ].join('\n'),
      ideogramWarning: `IA indisponível (${message}). Resultado gerado por composição local.`,
    }
  }
}

/**
 * Modo referência — saída alvo: 4 painéis (frente, costas, manga E, manga D).
 * Mockup comentado/desativado por enquanto.
 */
export async function runReferenceGenerationCycle(
  input: ReferenceCycleInput
): Promise<ReferenceCycleResult> {
  const { productionMode, moldOnly, palette, referencePng, userPrompt, clientBrief } = input

  if (productionMode === 'sublimation_total') {
    if (isAiOnlyJerseyArt()) {
      if (!hasImageMotorConfigured()) {
        throw new ImageGenerationError(
          'Motor de imagem não configurado. Modo IA-only exige OpenAI ou Gemini.',
          503,
          'motor_required'
        )
      }
      if (moldOnly === true) {
        throw new ImageGenerationError(
          'moldOnly não é suportado no modo IA-only. Desative moldOnly para gerar com IA.',
          422,
          'mold_only_disabled'
        )
      }
      return runAiSublimationCycle(input)
    }

    const wantAi = moldOnly !== true && hasImageMotorConfigured()
    if (wantAi) {
      return runAiSublimationCycle(input)
    }
    return runLocalSublimationCycle(input, 'local')
  }

  const { enrichedPrompt } = buildReferenceEnrichedPrompt(
    userPrompt,
    input.style,
    input.shirtModel,
    palette,
    productionMode,
    {
      mode: 'local',
      clientBrief,
      elementPositions: input.elementPositions,
      artLayout: input.artLayout,
      patternBrief: input.patternBrief,
      teamNamePlacement: input.teamNamePlacement,
    }
  )

  const chestBase = composeChestPrintFlatArt(userPrompt, palette)
  const artPng = await applyReferenceToChestPrintPng(chestBase, referencePng)

  return {
    enrichedPrompt,
    artPng,
    mockupJpg: PLACEHOLDER_MOCKUP_JPG,
    mockupRawPng: artPng,
    matrizTexturePng: null,
    mold: null,
    ideogramWarning: null,
  }
}
