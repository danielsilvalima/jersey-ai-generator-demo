import sharp from 'sharp'
import type { BrandPalette } from '#models/art_generation'
import type { ClientBrief } from '#lib/prompt_builder'
import {
  buildCatalogCompositeEnrichedPrompt,
  buildCatalogCompositePrompt,
} from '#lib/catalog_composite_prompt_builder'
import { loadFixedGabaritoImage } from '#lib/fixed_gabarito'
import { loadFixedPrintShopLogo } from '#lib/fixed_print_shop_logo'
import { hasImageMotorConfigured } from '#lib/image_motor_config'
import { saveMotorIaAuditSnapshot } from '#lib/motor_ia_audit'
import ArtImageService, { ImageGenerationError } from '#services/art_image_service'

export type CatalogCompositeCycleInput = {
  userPrompt: string
  style: string
  shirtModel: string
  palette: BrandPalette
  clientBrief?: ClientBrief
  artLayout?: string
  patternBrief?: string
  teamNamePlacement?: string
  colorMode?: string
  mockupBasePng: Buffer
  designReferencePng: Buffer
  /** Ignorado na V1 — logo vem de assets/logos/gad-sport-logo-motor.png */
  printShopLogoPng?: Buffer
  /** Se omitido, carrega assets/gabarito/gabarito.jpg */
  gabaritoPng?: Buffer
  generationId?: number
}

export type CatalogCompositeCycleResult = {
  enrichedPrompt: string
  artPng: Buffer
  mockupJpg: Buffer
  rawPng: Buffer
  ideogramWarning: string | null
}

export async function runCatalogCompositeGenerationCycle(
  input: CatalogCompositeCycleInput
): Promise<CatalogCompositeCycleResult> {
  if (!hasImageMotorConfigured()) {
    throw new ImageGenerationError(
      'Motor de imagem não configurado. O modo catalog_composite_v1 exige OpenAI ou Gemini.',
      503,
      'motor_required'
    )
  }

  if (!input.mockupBasePng?.length) {
    throw new ImageGenerationError(
      'Mockup 3D (mockup3dReference) é obrigatório no modo catalog_composite_v1.',
      422,
      'mockup3d_required'
    )
  }
  if (!input.designReferencePng?.length) {
    throw new ImageGenerationError(
      'Referência de design é obrigatória no modo catalog_composite_v1.',
      422,
      'reference_required'
    )
  }

  const printShopLogoPng = await loadFixedPrintShopLogo()
  const gabaritoPng = input.gabaritoPng?.length
    ? input.gabaritoPng
    : await loadFixedGabaritoImage()

  const promptInput = {
    userPrompt: input.userPrompt,
    style: input.style,
    shirtModel: input.shirtModel,
    palette: input.palette,
    clientBrief: input.clientBrief,
    artLayout: input.artLayout,
    patternBrief: input.patternBrief,
    teamNamePlacement: input.teamNamePlacement,
    colorMode: input.colorMode ?? input.clientBrief?.colorMode ?? 'keep_reference',
  }

  const prompt = buildCatalogCompositePrompt(promptInput)
  const enrichedPrompt = buildCatalogCompositeEnrichedPrompt(promptInput)

  console.log('\n========== [V1] catalog_composite prompt (pré-envio ao motor) ==========')
  console.log(`generationId=${input.generationId ?? 'n/a'}`)
  console.log(
    `bytes mockup3d=${input.mockupBasePng.length} logo(fixed)=${printShopLogoPng.length} referencia=${input.designReferencePng.length} gabarito=${gabaritoPng.length}`
  )
  console.log('logoAsset=assets/logos/gad-sport-logo-motor.png')
  console.log('imageOrder=1:mockup3d 2:logo(fixed asset) 3:referencia 4:gabarito')
  console.log('--- prompt visual ---')
  console.log(prompt)
  console.log('=======================================================================\n')

  const artImage = new ArtImageService()
  const generated = await artImage.generateCatalogComposite(prompt, input.palette, {
    mockupBasePng: input.mockupBasePng,
    designReferencePng: input.designReferencePng,
    printShopLogoPng,
    gabaritoPng,
  })

  console.log(
    `[V1] catalog_composite motor OK generationId=${input.generationId ?? 'n/a'} provider=${generated.provider} rawBytes=${generated.buffer.length}`
  )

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
