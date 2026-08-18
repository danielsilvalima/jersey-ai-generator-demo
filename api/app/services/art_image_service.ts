import type { BrandPalette } from '#models/art_generation'
import {
  resolveActiveImageMotor,
  type ImageMotorProvider,
} from '#lib/image_motor_config'
import type { ImageMotorReferenceOptions, PresentationMockupImages, CatalogCompositeImages, CatalogCompositeV2Images, MockupAssetEditImages } from '#lib/image_motor_types'
import {
  logAndSanitizeMissingMotor,
  logAndSanitizeMotorFailure,
} from '#lib/image_motor_errors'
import { shouldUseMockImageMotor } from '#lib/jersey_pipeline_mode'
import { composeTwoPanelTextureFromPrompt } from '#lib/flat_art_composer'
import GeminiImageService, { GeminiImageError } from '#services/gemini_image_service'
import IdeogramService, { IdeogramError } from '#services/ideogram_service'
import OpenAIImageService, { OpenAIImageError } from '#services/openai_image_service'

export type { ImageMotorProvider } from '#lib/image_motor_config'
export { hasImageMotorConfigured, resolveActiveImageMotor } from '#lib/image_motor_config'
export type { ImageMotorReferenceOptions, PresentationMockupImages, CatalogCompositeImages, CatalogCompositeV2Images, MockupAssetEditImages } from '#lib/image_motor_types'

export type ArtImageGenerateOptions = {
  sportsJersey?: boolean
}

export type ArtImageGenerateResult = {
  buffer: Buffer
  provider: ImageMotorProvider
}

export class ImageGenerationError extends Error {
  readonly statusCode?: number
  readonly code?: string

  constructor(message: string, statusCode?: number, code?: string) {
    super(message)
    this.name = 'ImageGenerationError'
    this.statusCode = statusCode
    this.code = code
  }
}

/** Never forward upstream 401 - client may treat it as logout. */
export function httpStatusForImageGenerationError(err: ImageGenerationError): number {
  if (err.statusCode === 401) return 502
  if (err.statusCode === 402) return 503
  if (err.statusCode === 422) return 422
  if (err.statusCode === 429) return 429
  return err.statusCode ?? 502
}

type MotorError = OpenAIImageError | GeminiImageError | IdeogramError

function wrapMotorError(err: MotorError, provider: ImageMotorProvider): ImageGenerationError {
  const payload = logAndSanitizeMotorFailure(provider, err.message, err.statusCode, err.code)
  return new ImageGenerationError(payload.message, payload.statusCode, payload.code)
}

function throwMissingMotorError(): never {
  const payload = logAndSanitizeMissingMotor()
  throw new ImageGenerationError(payload.message, payload.statusCode, payload.code)
}

function mockSportsPlaceholder(prompt: string, palette: BrandPalette): ArtImageGenerateResult {
  return {
    buffer: composeTwoPanelTextureFromPrompt(prompt, palette),
    provider: 'mock',
  }
}

export default class ArtImageService {
  async generateArtPng(
    prompt: string,
    palette: BrandPalette,
    options: ArtImageGenerateOptions = {}
  ): Promise<ArtImageGenerateResult> {
    const motor = resolveActiveImageMotor()

    if (motor === 'openai') {
      try {
        const openai = new OpenAIImageService()
        const buffer = await openai.generateArtPng(prompt, options)
        return { buffer, provider: 'openai' }
      } catch (err) {
        if (err instanceof OpenAIImageError) throw wrapMotorError(err, 'openai')
        throw err
      }
    }

    if (motor === 'gemini') {
      try {
        const gemini = new GeminiImageService()
        const buffer = await gemini.generateArtPng(prompt, options)
        return { buffer, provider: 'gemini' }
      } catch (err) {
        if (err instanceof GeminiImageError) throw wrapMotorError(err, 'gemini')
        throw err
      }
    }

    if (motor === 'ideogram') {
      try {
        const ideogram = new IdeogramService()
        const buffer = await ideogram.generateArtPng(prompt, palette, options)
        return { buffer, provider: 'ideogram' }
      } catch (err) {
        if (err instanceof IdeogramError) throw wrapMotorError(err, 'ideogram')
        throw err
      }
    }

    if (shouldUseMockImageMotor()) {
      return mockSportsPlaceholder(prompt, palette)
    }

    throwMissingMotorError()
  }

  async generateMockupFromReference(
    referencePng: Buffer,
    prompt: string,
    palette: BrandPalette,
    options: ImageMotorReferenceOptions = {}
  ): Promise<ArtImageGenerateResult> {
    const motor = resolveActiveImageMotor()

    if (motor === 'openai') {
      try {
        const openai = new OpenAIImageService()
        const buffer = await openai.generateMockupFromReference(
          referencePng,
          prompt,
          palette,
          options
        )
        return { buffer, provider: 'openai' }
      } catch (err) {
        if (err instanceof OpenAIImageError) throw wrapMotorError(err, 'openai')
        throw err
      }
    }

    if (motor === 'gemini') {
      try {
        const gemini = new GeminiImageService()
        const buffer = await gemini.generateMockupFromReference(
          referencePng,
          prompt,
          palette,
          options
        )
        return { buffer, provider: 'gemini' }
      } catch (err) {
        if (err instanceof GeminiImageError) throw wrapMotorError(err, 'gemini')
        throw err
      }
    }

    if (motor === 'ideogram') {
      try {
        const ideogram = new IdeogramService()
        const buffer = await ideogram.generateMockupFromReference(
          referencePng,
          prompt,
          palette,
          options
        )
        return { buffer, provider: 'ideogram' }
      } catch (err) {
        if (err instanceof IdeogramError) throw wrapMotorError(err, 'ideogram')
        throw err
      }
    }

    if (shouldUseMockImageMotor()) {
      return mockSportsPlaceholder(prompt, palette)
    }

    throwMissingMotorError()
  }

  async generatePresentationMockup(
    prompt: string,
    palette: BrandPalette,
    images: PresentationMockupImages
  ): Promise<ArtImageGenerateResult> {
    const motor = resolveActiveImageMotor()

    if (motor === 'openai') {
      try {
        const openai = new OpenAIImageService()
        const buffer = await openai.generatePresentationMockup(prompt, palette, images)
        return { buffer, provider: 'openai' }
      } catch (err) {
        if (err instanceof OpenAIImageError) throw wrapMotorError(err, 'openai')
        throw err
      }
    }

    if (motor === 'gemini') {
      try {
        const gemini = new GeminiImageService()
        const buffer = await gemini.generatePresentationMockup(prompt, palette, images)
        return { buffer, provider: 'gemini' }
      } catch (err) {
        if (err instanceof GeminiImageError) throw wrapMotorError(err, 'gemini')
        throw err
      }
    }

    if (motor === 'ideogram') {
      throw new ImageGenerationError(
        'Modo 3D exige motor multimodal com tres imagens de entrada. Configure OpenAI ou Gemini.',
        503,
        'presentation_mockup_motor_required'
      )
    }

    throwMissingMotorError()
  }

  async generateCatalogComposite(
    prompt: string,
    palette: BrandPalette,
    images: CatalogCompositeImages
  ): Promise<ArtImageGenerateResult> {
    const motor = resolveActiveImageMotor()

    if (motor === 'openai') {
      try {
        const openai = new OpenAIImageService()
        const buffer = await openai.generateCatalogComposite(prompt, palette, images)
        return { buffer, provider: 'openai' }
      } catch (err) {
        if (err instanceof OpenAIImageError) throw wrapMotorError(err, 'openai')
        throw err
      }
    }

    if (motor === 'gemini') {
      try {
        const gemini = new GeminiImageService()
        const buffer = await gemini.generateCatalogComposite(prompt, palette, images)
        return { buffer, provider: 'gemini' }
      } catch (err) {
        if (err instanceof GeminiImageError) throw wrapMotorError(err, 'gemini')
        throw err
      }
    }

    if (motor === 'ideogram') {
      throw new ImageGenerationError(
        'Modo catalog_composite_v1 exige motor multimodal com quatro imagens. Configure OpenAI ou Gemini.',
        503,
        'catalog_composite_motor_required'
      )
    }

    throwMissingMotorError()
  }

  async generateCatalogCompositeV2(
    prompt: string,
    palette: BrandPalette,
    images: CatalogCompositeV2Images
  ): Promise<ArtImageGenerateResult> {
    const motor = resolveActiveImageMotor()

    if (motor === 'openai') {
      try {
        const openai = new OpenAIImageService()
        const buffer = await openai.generateCatalogCompositeV2(prompt, palette, images)
        return { buffer, provider: 'openai' }
      } catch (err) {
        if (err instanceof OpenAIImageError) throw wrapMotorError(err, 'openai')
        throw err
      }
    }

    if (motor === 'gemini') {
      try {
        const gemini = new GeminiImageService()
        const buffer = await gemini.generateCatalogCompositeV2(prompt, palette, images)
        return { buffer, provider: 'gemini' }
      } catch (err) {
        if (err instanceof GeminiImageError) throw wrapMotorError(err, 'gemini')
        throw err
      }
    }

    if (motor === 'ideogram') {
      throw new ImageGenerationError(
        'Modo catalog_composite_v2 exige motor multimodal (mockup + referência). Configure OpenAI ou Gemini.',
        503,
        'catalog_composite_motor_required'
      )
    }

    throwMissingMotorError()
  }

  async editMockupAssets(prompt: string, images: MockupAssetEditImages): Promise<ArtImageGenerateResult> {
    const openaiKey = process.env.OPENAI_API_KEY?.trim()
    if (!openaiKey) {
      throw new ImageGenerationError(
        'Aplicação de assets extras no mockup exige OpenAI configurada neste release.',
        503,
        'mockup_asset_openai_required'
      )
    }
    try {
      const openai = new OpenAIImageService()
      const buffer = await openai.editMockupAssets(prompt, images)
      return { buffer, provider: 'openai' }
    } catch (err) {
      if (err instanceof OpenAIImageError) throw wrapMotorError(err, 'openai')
      throw err
    }
  }
}
