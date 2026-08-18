import sharp from 'sharp'
import type { BrandPalette } from '#models/art_generation'
import type { ClientBrief } from '#lib/prompt_builder'
import {
  buildCatalogCompositeV2EnrichedPrompt,
  buildCatalogCompositeV2Prompt,
} from '#lib/catalog_composite_prompt_builder_v2'
import {
  loadFixedMockupBackground,
  resolveCollarBannerLabel,
  resolveMockupBackgroundRelPath,
} from '#lib/fixed_mockup_background'
import { loadFixedPrintShopLogo } from '#lib/fixed_print_shop_logo'
import { hasImageMotorConfigured } from '#lib/image_motor_config'
import { saveMotorIaAuditSnapshot } from '#lib/motor_ia_audit'
import ArtImageService, { ImageGenerationError } from '#services/art_image_service'

export type CatalogCompositeV2CycleInput = {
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
  /** Ignorado — logo vem de assets/logos/gad-sport-logo-motor.png */
  printShopLogoPng?: Buffer
  generationId?: number
}

export type CatalogCompositeV2CycleResult = {
  enrichedPrompt: string
  artPng: Buffer
  mockupJpg: Buffer
  rawPng: Buffer
  ideogramWarning: string | null
}

export async function runCatalogCompositeV2GenerationCycle(
  input: CatalogCompositeV2CycleInput
): Promise<CatalogCompositeV2CycleResult> {
  if (!hasImageMotorConfigured()) {
    throw new ImageGenerationError(
      'Motor de imagem não configurado. O modo catalog_composite_v2 exige OpenAI ou Gemini.',
      503,
      'motor_required'
    )
  }

  if (!input.mockupBasePng?.length) {
    throw new ImageGenerationError(
      'Mockup 3D (mockup3dReference) é obrigatório no modo catalog_composite_v2.',
      422,
      'mockup3d_required'
    )
  }
  if (!input.designReferencePng?.length) {
    throw new ImageGenerationError(
      'Referência de design é obrigatória no modo catalog_composite_v2.',
      422,
      'reference_required'
    )
  }

  const printShopLogoPng = await loadFixedPrintShopLogo()
  const mockupBackgroundPng = await loadFixedMockupBackground(input.shirtModel)
  const bgRelPath = resolveMockupBackgroundRelPath(input.shirtModel)
  const bannerLabel = resolveCollarBannerLabel(input.shirtModel)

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

  const prompt = buildCatalogCompositeV2Prompt(promptInput)
  const enrichedPrompt = buildCatalogCompositeV2EnrichedPrompt(promptInput)

  console.log('\n========== [V2] catalog_composite prompt (pré-envio ao motor) ==========')
  console.log(`generationId=${input.generationId ?? 'n/a'}`)
  console.log(
    `bytes mockup3d=${input.mockupBasePng.length} logo(fixed)=${printShopLogoPng.length} referencia=${input.designReferencePng.length} fundo=${mockupBackgroundPng.length}`
  )
  console.log('logoAsset=assets/logos/gad-sport-logo-motor.png')
  console.log(`bgAsset=${bgRelPath} banner="${bannerLabel}"`)
  console.log('imageOrder=1:mockup3d 2:logo(fixed) 3:referencia 4:fundo(fixed por gola)')
  console.log(
    'logoRule=3D: GAD peito/costas; bermuda: GAD perna esq + numero perna dir (se houver); 2D: SO padrao'
  )
  console.log('bgRule=3D only — trocar cenario do Image 1 pelo Image 4')
  console.log('layout=30% mockup3D | 70% 2D; TOP FRONT|BACK 60x80; BOTTOM manga|manga 25x55')
  console.log('panels=frente/costas 60x80; mangas 25x55 side-by-side below')
  console.log('--- prompt visual ---')
  console.log(prompt)
  console.log('=======================================================================\n')

  const artImage = new ArtImageService()
  const generated = await artImage.generateCatalogCompositeV2(prompt, input.palette, {
    mockupBasePng: input.mockupBasePng,
    designReferencePng: input.designReferencePng,
    printShopLogoPng,
    mockupBackgroundPng,
  })

  console.log(
    `[V2] catalog_composite motor OK generationId=${input.generationId ?? 'n/a'} provider=${generated.provider} rawBytes=${generated.buffer.length}`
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
