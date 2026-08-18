import sharp from 'sharp'
import type { BrandPalette } from '#models/art_generation'
import type { ClientBrief } from '#lib/prompt_builder'
import {
  buildPresentationMockupEnrichedPrompt,
  buildPresentationMockupPrompt,
} from '#lib/presentation_mockup_prompt_builder'
import { hasImageMotorConfigured } from '#lib/image_motor_config'
import { saveMotorIaAuditSnapshot } from '#lib/motor_ia_audit'
import ArtImageService, { ImageGenerationError } from '#services/art_image_service'

export type PresentationMockupCycleInput = {
  userPrompt: string
  style: string
  shirtModel: string
  palette: BrandPalette
  clientBrief?: ClientBrief
  patternBrief?: string
  mockupBasePng: Buffer
  designReferencePng: Buffer
  printShopLogoPng: Buffer
  generationId?: number
}

export type PresentationMockupCycleResult = {
  enrichedPrompt: string
  artPng: Buffer
  mockupJpg: Buffer
  rawPng: Buffer
  ideogramWarning: string | null
}

export async function runPresentationMockupGenerationCycle(
  input: PresentationMockupCycleInput
): Promise<PresentationMockupCycleResult> {
  if (!hasImageMotorConfigured()) {
    throw new ImageGenerationError(
      'Motor de imagem nao configurado. O modo 3D exige OpenAI ou Gemini configurado.',
      503,
      'motor_required'
    )
  }

  const prompt = buildPresentationMockupPrompt(input)
  const enrichedPrompt = buildPresentationMockupEnrichedPrompt(input)
  const artImage = new ArtImageService()
  const generated = await artImage.generatePresentationMockup(prompt, input.palette, {
    mockupBasePng: input.mockupBasePng,
    designReferencePng: input.designReferencePng,
    printShopLogoPng: input.printShopLogoPng,
  })

  if (input.generationId) {
    await saveMotorIaAuditSnapshot(input.generationId, generated.buffer, {
      provider: generated.provider,
      endpoint:
        generated.provider === 'ideogram'
          ? 'unsupported'
          : generated.provider === 'openai'
            ? 'images/edits'
            : 'generateContent',
    })
  }

  const artPng = await sharp(generated.buffer).rotate().png().toBuffer()
  const mockupJpg = await sharp(generated.buffer)
    .rotate()
    .jpeg({ quality: 94, mozjpeg: true })
    .toBuffer()

  return {
    enrichedPrompt,
    artPng,
    mockupJpg,
    rawPng: generated.buffer,
    ideogramWarning: null,
  }
}

