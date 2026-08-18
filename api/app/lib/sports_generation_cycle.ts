import { applyTypographyToTwoPanelPng, composeTwoPanelTextureFromPrompt } from '#lib/flat_art_composer'
import { composeMockupJpeg } from '#lib/mockup_composer'
import { composeSublimationMold, type MatrizComposeResult } from '#lib/matriz_composer'
import {
  isAiOnlyJerseyArt,
  shouldApplyLocalJerseyCompositor,
  shouldUseMockImageMotor,
} from '#lib/jersey_pipeline_mode'
import type { MoldPanelsConfig } from '#lib/mold_template'
import { buildGenerationPrompts, type ClientBrief, type ProductionMode } from '#lib/prompt_builder'
import {
  applyReferencesToTwoPanelPng,
  composeTwoPanelFromReference,
  type ElementPositions,
} from '#lib/reference_overlay'
import type { BrandPalette } from '#models/art_generation'
import ArtImageService, { ImageGenerationError } from '#services/art_image_service'
import { saveMotorIaAuditSnapshot } from '#lib/motor_ia_audit'

export type SportsCycleInput = {
  userPrompt: string
  style: string
  shirtModel: string
  palette: BrandPalette
  clientBrief?: ClientBrief
  moldPanels?: MoldPanelsConfig
  moldOnly: boolean
  /** When true and keys configured, calls image motor (single attempt, no retry) */
  useImageMotor?: boolean
  elementPositions?: ElementPositions
  referenceRasters?: Buffer[]
  productionMode?: ProductionMode
  printShopLogoPng?: Buffer
  generationId?: number
}

export type SportsCycleResult = {
  enrichedPrompt: string
  sportsJersey: boolean
  textureBuffer: Buffer
  displayArtPng: Buffer
  mockupJpg: Buffer
  mold: MatrizComposeResult | null
  artFromImageMotor: boolean
  /** PNG bruto do motor, antes de referências/overlays — para debug */
  motorRawPng: Buffer | null
  /** Kept as ideogramWarning in API for front compat — holds any motor warning */
  ideogramWarning: string | null
  palette: BrandPalette
}

/**
 * PROJECT.md §6.4 — ciclo único:
 * prompt/referências → textura 2 painéis (Gemini/OpenAI) → matriz + mockup (engine 2D).
 */
export async function runSportsGenerationCycle(input: SportsCycleInput): Promise<SportsCycleResult> {
  const {
    userPrompt,
    style,
    shirtModel,
    palette: inputPalette,
    clientBrief,
    moldPanels,
    moldOnly,
    elementPositions,
    referenceRasters = [],
    productionMode = 'sublimation_total',
  } = input

  let palette = inputPalette

  const prompts = buildGenerationPrompts(
    userPrompt,
    style,
    shirtModel,
    palette,
    clientBrief,
    moldPanels,
    productionMode
  )

  let textureBuffer: Buffer | null = null
  let artFromImageMotor = false
  let motorRawPng: Buffer | null = null
  let ideogramWarning: string | null = null

  const hasReferences = referenceRasters.length > 0
  const mockImageMotor = shouldUseMockImageMotor()
  const applyLocalCompositor = shouldApplyLocalJerseyCompositor()
  const shouldCallImageMotor = !moldOnly && input.useImageMotor === true && !mockImageMotor

  if (isAiOnlyJerseyArt() && prompts.sportsJersey && !mockImageMotor) {
    if (moldOnly) {
      throw new ImageGenerationError(
        'moldOnly não é suportado no modo IA-only.',
        422,
        'mold_only_disabled'
      )
    }
    if (!input.useImageMotor) {
      throw new ImageGenerationError(
        'Motor de imagem não configurado. Modo IA-only exige OpenAI, Gemini ou Ideogram.',
        503,
        'motor_required'
      )
    }
  }

  if (shouldCallImageMotor) {
    const artImage = new ArtImageService()
    const result = await artImage.generateArtPng(prompts.ideogramPrompt, palette, {
      sportsJersey: true,
    })
    textureBuffer = result.buffer
    motorRawPng = result.buffer
    artFromImageMotor = true

    if (input.generationId) {
      await saveMotorIaAuditSnapshot(input.generationId, result.buffer, {
        provider: result.provider,
        endpoint: result.provider === 'ideogram' ? 'ideogram-v3/generate' : 'images/generations',
      })
    }
  }

  if (!textureBuffer) {
    if (isAiOnlyJerseyArt() && prompts.sportsJersey && !mockImageMotor) {
      throw new ImageGenerationError(
        'Motor de imagem não retornou arte. Verifique chaves OpenAI, Gemini ou Ideogram.',
        502,
        'image_motor_failed'
      )
    }
    textureBuffer = composeTwoPanelTextureFromPrompt(userPrompt, palette, clientBrief, moldPanels)
  }

  // [LOCAL-OFF] Não colar referências por cima da saída IA em modo IA-only.
  if (hasReferences && !(isAiOnlyJerseyArt() && artFromImageMotor)) {
    if (moldOnly && referenceRasters.length >= 1 && !artFromImageMotor) {
      textureBuffer = await composeTwoPanelFromReference(referenceRasters[0], palette)
      if (referenceRasters.length > 1) {
        textureBuffer = await applyReferencesToTwoPanelPng(
          textureBuffer,
          referenceRasters.slice(1),
          elementPositions ?? { frente: true, costas: true }
        )
      }
    } else {
      textureBuffer = await applyReferencesToTwoPanelPng(
        textureBuffer,
        referenceRasters,
        elementPositions ?? { frente: true, costas: true }
      )
    }
  }

  // Mock / processamento local: overlay time → número grande → jogador (não enfraquecer compositor).
  const displayArtPng =
    artFromImageMotor && !applyLocalCompositor
      ? textureBuffer
      : applyLocalCompositor
        ? applyTypographyToTwoPanelPng(textureBuffer, userPrompt, palette, clientBrief)
        : textureBuffer

  const mold = prompts.sportsJersey
    ? await composeSublimationMold(textureBuffer, palette, {
        prompt: userPrompt,
        clientBrief,
        moldPanels,
        kitOverlay: applyLocalCompositor
          ? moldOnly && !artFromImageMotor
            ? 'full'
            : 'typography'
          : 'none',
        fourPanelLayout: artFromImageMotor,
        printShopLogoPng: input.printShopLogoPng,
      })
    : null

  const mockupJpg = composeMockupJpeg(textureBuffer, palette, {
    sportsJersey: true,
    prompt: userPrompt,
    clientBrief,
    skipBrandingOverlay: artFromImageMotor && !applyLocalCompositor,
  })

  return {
    enrichedPrompt: prompts.enrichedPrompt,
    sportsJersey: prompts.sportsJersey,
    textureBuffer,
    displayArtPng,
    mockupJpg,
    mold,
    artFromImageMotor,
    motorRawPng,
    ideogramWarning,
    palette,
  }
}
