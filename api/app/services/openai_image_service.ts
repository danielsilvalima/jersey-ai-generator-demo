import { Blob } from 'node:buffer'
import env from '#start/env'
import { withNetworkRetry } from '#lib/http_retry'
import { prepareReferenceImageForMotor, prepareLogoImageForMotor } from '#lib/reference_image_prep'
import { FOUR_PANEL_ASPECT_HINT } from '#lib/four_panel_layout'
import { resolveOpenAIImageModel, resolveOpenAIImageQuality } from '#lib/image_motor_config'
import type { BrandPalette } from '#models/art_generation'
import axios from 'axios'
import type {
  ImageMotorReferenceOptions,
  PresentationMockupImages,
  CatalogCompositeImages,
  CatalogCompositeV2Images,
  MockupAssetEditImages,
} from '#lib/image_motor_types'

export type OpenAIImageGenerateOptions = {
  sportsJersey?: boolean
}

type OpenAIImageResponse = {
  data?: Array<{ b64_json?: string; url?: string }>
  error?: { message?: string; type?: string; code?: string }
}

const GENERATION_TIMEOUT_MS = 180_000
const EDIT_TIMEOUT_MS = 300_000

export class OpenAIImageError extends Error {
  readonly statusCode?: number
  readonly code?: string

  constructor(message: string, statusCode?: number, code?: string) {
    super(message)
    this.name = 'OpenAIImageError'
    this.statusCode = statusCode
    this.code = code
  }
}

function resolveBaseUrl(): string {
  const configured = env.get('OPENAI_BASE_URL')?.trim()
  return (configured || 'https://api.openai.com/v1').replace(/\/$/, '')
}

function resolveSize(sportsJersey: boolean): string {
  return sportsJersey ? FOUR_PANEL_ASPECT_HINT.replace(' landscape', '') : '1024x1024'
}

/** Paisagem suportada pela OpenAI images API (1536×1024). */
const REFERENCE_MOCKUP_SIZE = '1536x1024'
const PRESENTATION_MOCKUP_SIZE = '1536x1024'
const MOCKUP_ASSET_EDIT_SIZE = '1024x1536'

function resolveApiKey(): string {
  const apiKey = env.get('OPENAI_API_KEY')?.trim() ?? ''
  if (!apiKey) {
    throw new OpenAIImageError('OPENAI_API_KEY missing.', 502, 'missing_api_key')
  }
  return apiKey
}

function wrapAxiosNetworkError(err: unknown): never {
  const message = err instanceof Error ? err.message : String(err)
  throw new OpenAIImageError(`Network error calling OpenAI: ${message}`, 502, 'network_error')
}

async function decodeOpenAIImageResponse(body: OpenAIImageResponse): Promise<Buffer> {
  const item = body.data?.[0]
  if (item?.b64_json) {
    return Buffer.from(item.b64_json, 'base64')
  }

  if (item?.url) {
    try {
      const imageResponse = await axios.get<ArrayBuffer>(item.url, {
        responseType: 'arraybuffer',
        timeout: 60_000,
        validateStatus: (s) => s >= 200 && s < 300,
      })
      return Buffer.from(imageResponse.data)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      throw new OpenAIImageError(`Failed to download OpenAI image: ${message}`, 502, 'download_error')
    }
  }

  throw new OpenAIImageError('OpenAI returned no image in response.', 502, 'missing_image')
}

function mapOpenAIFailure(status: number, body: OpenAIImageResponse): OpenAIImageError {
  const detail = body.error?.message?.trim()

  if (status === 401) {
    return new OpenAIImageError(detail ?? 'OpenAI API key invalid or unauthorized.', 401, 'invalid_api_key')
  }
  if (status === 429) {
    return new OpenAIImageError('OpenAI rate limit exceeded.', 429, 'rate_limited')
  }
  if (status === 400) {
    const billingLimit =
      detail?.toLowerCase().includes('billing hard limit') ||
      body.error?.code === 'billing_hard_limit_reached'
    if (billingLimit) {
      return new OpenAIImageError(detail ?? 'OpenAI billing hard limit reached.', 402, 'billing_limit')
    }
    return new OpenAIImageError(
      detail ?? 'Prompt rejected by OpenAI.',
      400,
      'invalid_request'
    )
  }

  return new OpenAIImageError(
    detail ?? `OpenAI returned HTTP ${status} while generating image.`,
    status >= 400 && status < 600 ? status : 502,
    'openai_error'
  )
}

function resolveReferenceInputFidelity(): 'high' | 'low' {
  const configured = env.get('OPENAI_IMAGE_INPUT_FIDELITY')?.trim().toLowerCase()
  if (configured === 'high' || configured === 'low') return configured
  return 'low'
}

/**
 * gpt-image-2 sempre processa inputs em alta fidelidade e rejeita o parâmetro input_fidelity.
 * gpt-image-1 / gpt-image-1.5 aceitam high|low.
 */
function modelSupportsInputFidelity(model: string): boolean {
  const normalized = model.trim().toLowerCase()
  if (!normalized) return true
  if (normalized === 'gpt-image-2' || normalized.startsWith('gpt-image-2-')) return false
  return true
}

function appendInputFidelityIfSupported(
  form: FormData,
  model: string,
  inputFidelity: 'high' | 'low'
): void {
  if (!modelSupportsInputFidelity(model)) return
  form.append('input_fidelity', inputFidelity)
}

function buildEditFormData(
  referencePng: Buffer,
  prompt: string,
  model: string,
  quality: string,
  inputFidelity: 'high' | 'low',
  printShopLogoPng?: Buffer
): FormData {
  const form = new FormData()
  form.append('model', model)
  form.append('prompt', prompt)
  appendInputFidelityIfSupported(form, model, inputFidelity)
  form.append('n', '1')
  form.append('size', REFERENCE_MOCKUP_SIZE)
  form.append('quality', quality)
  form.append(
    'image[]',
    new Blob([new Uint8Array(referencePng)], { type: 'image/png' }),
    'reference.png'
  )
  if (printShopLogoPng && printShopLogoPng.length > 0) {
    form.append(
      'image[]',
      new Blob([new Uint8Array(printShopLogoPng)], { type: 'image/png' }),
      'print-shop-logo.png'
    )
  }
  return form
}

function buildPresentationFormData(
  images: PresentationMockupImages,
  prompt: string,
  model: string,
  quality: string,
  inputFidelity: 'high' | 'low'
): FormData {
  const form = new FormData()
  form.append('model', model)
  form.append('prompt', prompt)
  appendInputFidelityIfSupported(form, model, inputFidelity)
  form.append('n', '1')
  form.append('size', PRESENTATION_MOCKUP_SIZE)
  form.append('quality', quality)
  form.append(
    'image[]',
    new Blob([new Uint8Array(images.mockupBasePng)], { type: 'image/png' }),
    'mockup3d.jpeg'
  )
  form.append(
    'image[]',
    new Blob([new Uint8Array(images.designReferencePng)], { type: 'image/png' }),
    'referencia.jpeg'
  )
  form.append(
    'image[]',
    new Blob([new Uint8Array(images.printShopLogoPng)], { type: 'image/png' }),
    'logo.jpeg'
  )
  return form
}

function buildCatalogCompositeFormData(
  images: CatalogCompositeImages,
  prompt: string,
  model: string,
  quality: string,
  inputFidelity: 'high' | 'low'
): FormData {
  // Ordem: mockup → logo → referencia → gabarito (logo cedo para fidelidade)
  const form = new FormData()
  form.append('model', model)
  form.append('prompt', prompt)
  appendInputFidelityIfSupported(form, model, inputFidelity)
  form.append('n', '1')
  form.append('size', PRESENTATION_MOCKUP_SIZE)
  form.append('quality', quality)
  form.append(
    'image[]',
    new Blob([new Uint8Array(images.mockupBasePng)], { type: 'image/png' }),
    'mockup3d.jpeg'
  )
  form.append(
    'image[]',
    new Blob([new Uint8Array(images.printShopLogoPng)], { type: 'image/png' }),
    'logo.jpeg'
  )
  form.append(
    'image[]',
    new Blob([new Uint8Array(images.designReferencePng)], { type: 'image/png' }),
    'referencia.jpeg'
  )
  form.append(
    'image[]',
    new Blob([new Uint8Array(images.gabaritoPng)], { type: 'image/png' }),
    'gabarito.jpg'
  )
  return form
}

function buildCatalogCompositeV2FormData(
  images: CatalogCompositeV2Images,
  prompt: string,
  model: string,
  quality: string,
  inputFidelity: 'high' | 'low'
): FormData {
  // Ordem: mockup → logo → referencia → fundo (fundo só no 3D, via prompt)
  const form = new FormData()
  form.append('model', model)
  form.append('prompt', prompt)
  appendInputFidelityIfSupported(form, model, inputFidelity)
  form.append('n', '1')
  form.append('size', PRESENTATION_MOCKUP_SIZE)
  form.append('quality', quality)
  form.append(
    'image[]',
    new Blob([new Uint8Array(images.mockupBasePng)], { type: 'image/png' }),
    'mockup3d.jpeg'
  )
  form.append(
    'image[]',
    new Blob([new Uint8Array(images.printShopLogoPng)], { type: 'image/png' }),
    'logo.jpeg'
  )
  form.append(
    'image[]',
    new Blob([new Uint8Array(images.designReferencePng)], { type: 'image/png' }),
    'referencia.jpeg'
  )
  form.append(
    'image[]',
    new Blob([new Uint8Array(images.mockupBackgroundPng)], { type: 'image/png' }),
    'fundo.jpeg'
  )
  return form
}

export default class OpenAIImageService {
  async generateArtPng(prompt: string, options: OpenAIImageGenerateOptions = {}): Promise<Buffer> {
    const apiKey = resolveApiKey()
    const sportsJersey = options.sportsJersey === true
    const model = resolveOpenAIImageModel()
    const quality = resolveOpenAIImageQuality()

    const response = await withNetworkRetry(async () => {
      try {
        return await axios.post<OpenAIImageResponse>(
          `${resolveBaseUrl()}/images/generations`,
          {
            model,
            prompt,
            n: 1,
            size: resolveSize(sportsJersey),
            quality,
          },
          {
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            timeout: GENERATION_TIMEOUT_MS,
            maxBodyLength: Infinity,
            maxContentLength: Infinity,
            validateStatus: () => true,
          }
        )
      } catch (err) {
        wrapAxiosNetworkError(err)
      }
    })

    if (response.status < 200 || response.status >= 300) {
      throw mapOpenAIFailure(response.status, response.data ?? {})
    }

    return decodeOpenAIImageResponse(response.data ?? {})
  }

  /** Reference image + optional print-shop logo + prompt → images/edits (multipart). */
  async generateMockupFromReference(
    referencePng: Buffer,
    prompt: string,
    _palette?: BrandPalette,
    options: ImageMotorReferenceOptions = {}
  ): Promise<Buffer> {
    const apiKey = resolveApiKey()
    const model = resolveOpenAIImageModel()
    const quality = resolveOpenAIImageQuality()
    const inputFidelity = resolveReferenceInputFidelity()
    const preparedReference = await prepareReferenceImageForMotor(referencePng)
    const preparedLogo = options.printShopLogoPng
      ? await prepareReferenceImageForMotor(options.printShopLogoPng)
      : undefined
    const size = REFERENCE_MOCKUP_SIZE
    const endpoint = `${resolveBaseUrl()}/images/edits`

    console.log('\n========== [V2] OpenAI images/edits — payload (pré-envio) ==========')
    console.log(
      JSON.stringify(
        {
          endpoint,
          method: 'POST',
          model,
          prompt,
          input_fidelity: modelSupportsInputFidelity(model)
            ? inputFidelity
            : 'omitted (gpt-image-2 auto high)',
          n: 1,
          size,
          quality,
          images: [
            {
              field: 'image[]',
              filename: 'reference.png',
              mimeType: 'image/png',
              bytesPrepared: preparedReference.length,
              bytesOriginal: referencePng.length,
            },
            preparedLogo
              ? {
                  field: 'image[]',
                  filename: 'print-shop-logo.png',
                  mimeType: 'image/png',
                  bytesPrepared: preparedLogo.length,
                  bytesOriginal: options.printShopLogoPng!.length,
                }
              : null,
          ].filter(Boolean),
          headers: {
            Authorization: 'Bearer ***',
            'Content-Type': 'multipart/form-data (FormData)',
          },
        },
        null,
        2
      )
    )
    console.log('====================================================================\n')

    const form = buildEditFormData(
      preparedReference,
      prompt,
      model,
      quality,
      inputFidelity,
      preparedLogo
    )

    const response = await withNetworkRetry(
      async () => {
        try {
          return await axios.post<OpenAIImageResponse>(endpoint, form, {
            headers: {
              Authorization: `Bearer ${apiKey}`,
            },
            timeout: EDIT_TIMEOUT_MS,
            maxBodyLength: Infinity,
            maxContentLength: Infinity,
            validateStatus: () => true,
          })
        } catch (err) {
          wrapAxiosNetworkError(err)
        }
      },
      { attempts: 3, baseDelayMs: 3_000 }
    )

    if (response.status < 200 || response.status >= 300) {
      throw mapOpenAIFailure(response.status, response.data ?? {})
    }

    return decodeOpenAIImageResponse(response.data ?? {})
  }

  async generatePresentationMockup(
    prompt: string,
    _palette: BrandPalette,
    images: PresentationMockupImages
  ): Promise<Buffer> {
    const apiKey = resolveApiKey()
    const model = resolveOpenAIImageModel()
    const quality = resolveOpenAIImageQuality()
    const inputFidelity: 'high' | 'low' = 'high'
    const preparedImages: PresentationMockupImages = {
      mockupBasePng: await prepareReferenceImageForMotor(images.mockupBasePng),
      designReferencePng: await prepareReferenceImageForMotor(images.designReferencePng),
      printShopLogoPng: await prepareReferenceImageForMotor(images.printShopLogoPng),
    }
    const endpoint = `${resolveBaseUrl()}/images/edits`

    console.log('\n========== [3D] Image engine presentation mockup payload ==========')
    console.log(
      JSON.stringify(
        {
          endpoint,
          method: 'POST',
          model,
          input_fidelity: modelSupportsInputFidelity(model)
            ? inputFidelity
            : 'omitted (gpt-image-2 auto high)',
          n: 1,
          size: PRESENTATION_MOCKUP_SIZE,
          quality,
          images: [
            { filename: 'mockup3d.jpeg', role: 'mockup_base', bytes: preparedImages.mockupBasePng.length },
            {
              filename: 'referencia.jpeg',
              role: 'design_reference',
              bytes: preparedImages.designReferencePng.length,
            },
            { filename: 'logo.jpeg', role: 'print_shop_logo', bytes: preparedImages.printShopLogoPng.length },
          ],
          headers: { Authorization: 'Bearer ***' },
        },
        null,
        2
      )
    )
    console.log('==================================================================\n')

    const form = buildPresentationFormData(preparedImages, prompt, model, quality, inputFidelity)
    const response = await withNetworkRetry(
      async () => {
        try {
          return await axios.post<OpenAIImageResponse>(endpoint, form, {
            headers: {
              Authorization: `Bearer ${apiKey}`,
            },
            timeout: EDIT_TIMEOUT_MS,
            maxBodyLength: Infinity,
            maxContentLength: Infinity,
            validateStatus: () => true,
          })
        } catch (err) {
          wrapAxiosNetworkError(err)
        }
      },
      { attempts: 3, baseDelayMs: 3_000 }
    )

    if (response.status < 200 || response.status >= 300) {
      throw mapOpenAIFailure(response.status, response.data ?? {})
    }

    return decodeOpenAIImageResponse(response.data ?? {})
  }

  async generateCatalogComposite(
    prompt: string,
    _palette: BrandPalette,
    images: CatalogCompositeImages
  ): Promise<Buffer> {
    const apiKey = resolveApiKey()
    const model = resolveOpenAIImageModel()
    const quality = resolveOpenAIImageQuality()
    const inputFidelity: 'high' | 'low' = 'high'
    const preparedImages: CatalogCompositeImages = {
      mockupBasePng: await prepareReferenceImageForMotor(images.mockupBasePng),
      designReferencePng: await prepareReferenceImageForMotor(images.designReferencePng),
      printShopLogoPng: await prepareLogoImageForMotor(images.printShopLogoPng),
      gabaritoPng: await prepareReferenceImageForMotor(images.gabaritoPng),
    }
    const endpoint = `${resolveBaseUrl()}/images/edits`

    console.log('\n========== [V1] OpenAI catalog composite payload ==========')
    console.log(
      JSON.stringify(
        {
          endpoint,
          method: 'POST',
          model,
          input_fidelity: modelSupportsInputFidelity(model) ? inputFidelity : 'omitted (gpt-image-2 auto high)',
          n: 1,
          size: PRESENTATION_MOCKUP_SIZE,
          quality,
          promptChars: prompt.length,
          imageOrder: ['1 mockup3d.jpeg', '2 logo.jpeg', '3 referencia.jpeg', '4 gabarito.jpg'],
          images: [
            { filename: 'mockup3d.jpeg', role: 'mockup_base', bytes: preparedImages.mockupBasePng.length },
            { filename: 'logo.jpeg', role: 'print_shop_logo', bytes: preparedImages.printShopLogoPng.length },
            {
              filename: 'referencia.jpeg',
              role: 'design_reference',
              bytes: preparedImages.designReferencePng.length,
            },
            { filename: 'gabarito.jpg', role: 'gabarito', bytes: preparedImages.gabaritoPng.length },
          ],
          headers: { Authorization: 'Bearer ***' },
        },
        null,
        2
      )
    )
    console.log('--- prompt completo (OpenAI) ---')
    console.log(prompt)
    console.log('==========================================================\n')

    const form = buildCatalogCompositeFormData(
      preparedImages,
      prompt,
      model,
      quality,
      inputFidelity
    )
    const response = await withNetworkRetry(
      async () => {
        try {
          return await axios.post<OpenAIImageResponse>(endpoint, form, {
            headers: {
              Authorization: `Bearer ${apiKey}`,
            },
            timeout: EDIT_TIMEOUT_MS,
            maxBodyLength: Infinity,
            maxContentLength: Infinity,
            validateStatus: () => true,
          })
        } catch (err) {
          wrapAxiosNetworkError(err)
        }
      },
      { attempts: 3, baseDelayMs: 3_000 }
    )

    if (response.status < 200 || response.status >= 300) {
      throw mapOpenAIFailure(response.status, response.data ?? {})
    }

    return decodeOpenAIImageResponse(response.data ?? {})
  }

  async generateCatalogCompositeV2(
    prompt: string,
    _palette: BrandPalette,
    images: CatalogCompositeV2Images
  ): Promise<Buffer> {
    const apiKey = resolveApiKey()
    const model = resolveOpenAIImageModel()
    const quality = resolveOpenAIImageQuality()
    const inputFidelity: 'high' | 'low' = 'high'
    const preparedImages: CatalogCompositeV2Images = {
      mockupBasePng: await prepareReferenceImageForMotor(images.mockupBasePng),
      designReferencePng: await prepareReferenceImageForMotor(images.designReferencePng),
      printShopLogoPng: await prepareLogoImageForMotor(images.printShopLogoPng),
      mockupBackgroundPng: await prepareReferenceImageForMotor(images.mockupBackgroundPng),
    }
    const endpoint = `${resolveBaseUrl()}/images/edits`

    console.log('\n========== [V2] OpenAI catalog composite payload ==========')
    console.log(
      JSON.stringify(
        {
          endpoint,
          method: 'POST',
          model,
          input_fidelity: modelSupportsInputFidelity(model)
            ? inputFidelity
            : 'omitted (gpt-image-2 auto high)',
          n: 1,
          size: PRESENTATION_MOCKUP_SIZE,
          quality,
          promptChars: prompt.length,
          imageOrder: ['1 mockup3d.jpeg', '2 logo.jpeg', '3 referencia.jpeg', '4 fundo.jpeg'],
          logoRule: '3D only — rectangles without logo',
          bgRule: '3D only — replace Image 1 environment with Image 4',
          images: [
            { filename: 'mockup3d.jpeg', role: 'mockup_base', bytes: preparedImages.mockupBasePng.length },
            { filename: 'logo.jpeg', role: 'print_shop_logo_3d_only', bytes: preparedImages.printShopLogoPng.length },
            {
              filename: 'referencia.jpeg',
              role: 'design_reference',
              bytes: preparedImages.designReferencePng.length,
            },
            {
              filename: 'fundo.jpeg',
              role: 'mockup_background_3d_only',
              bytes: preparedImages.mockupBackgroundPng.length,
            },
          ],
          headers: { Authorization: 'Bearer ***' },
        },
        null,
        2
      )
    )
    console.log('--- prompt completo (OpenAI V2) ---')
    console.log(prompt)
    console.log('==========================================================\n')

    const form = buildCatalogCompositeV2FormData(
      preparedImages,
      prompt,
      model,
      quality,
      inputFidelity
    )
    const response = await withNetworkRetry(
      async () => {
        try {
          return await axios.post<OpenAIImageResponse>(endpoint, form, {
            headers: {
              Authorization: `Bearer ${apiKey}`,
            },
            timeout: EDIT_TIMEOUT_MS,
            maxBodyLength: Infinity,
            maxContentLength: Infinity,
            validateStatus: () => true,
          })
        } catch (err) {
          wrapAxiosNetworkError(err)
        }
      },
      { attempts: 3, baseDelayMs: 3_000 }
    )

    if (response.status < 200 || response.status >= 300) {
      throw mapOpenAIFailure(response.status, response.data ?? {})
    }

    return decodeOpenAIImageResponse(response.data ?? {})
  }

  async editMockupAssets(prompt: string, images: MockupAssetEditImages): Promise<Buffer> {
    const apiKey = resolveApiKey()
    const model = resolveOpenAIImageModel()
    const quality = process.env.MOCKUP_ASSET_EDIT_QUALITY?.trim() || resolveOpenAIImageQuality()
    const inputFidelity: 'high' | 'low' = 'high'
    const prepared = {
      mockup3dPng: await prepareReferenceImageForMotor(images.mockup3dPng),
      placementGuidePng: await prepareReferenceImageForMotor(images.placementGuidePng),
      assetAtlasPng: await prepareLogoImageForMotor(images.assetAtlasPng),
    }
    const endpoint = `${resolveBaseUrl()}/images/edits`

    console.log('\n========== [V3] OpenAI mockup asset edit payload ==========')
    console.log(
      JSON.stringify(
        {
          endpoint,
          method: 'POST',
          model,
          size: MOCKUP_ASSET_EDIT_SIZE,
          quality,
          promptChars: prompt.length,
          imageOrder: ['1 mockup-3d.png', '2 placement-guide.png', '3 asset-atlas.png'],
          images: [
            { filename: 'mockup-3d.png', bytes: prepared.mockup3dPng.length },
            { filename: 'placement-guide.png', bytes: prepared.placementGuidePng.length },
            { filename: 'asset-atlas.png', bytes: prepared.assetAtlasPng.length },
          ],
        },
        null,
        2
      )
    )
    console.log('--- prompt (mockup assets) ---')
    console.log(prompt)
    console.log('==========================================================\n')

    const form = new FormData()
    form.append('model', model)
    form.append('prompt', prompt)
    appendInputFidelityIfSupported(form, model, inputFidelity)
    form.append('n', '1')
    form.append('size', MOCKUP_ASSET_EDIT_SIZE)
    form.append('quality', quality)
    form.append(
      'image[]',
      new Blob([new Uint8Array(prepared.mockup3dPng)], { type: 'image/png' }),
      'mockup-3d.png'
    )
    form.append(
      'image[]',
      new Blob([new Uint8Array(prepared.placementGuidePng)], { type: 'image/png' }),
      'placement-guide.png'
    )
    form.append(
      'image[]',
      new Blob([new Uint8Array(prepared.assetAtlasPng)], { type: 'image/png' }),
      'asset-atlas.png'
    )

    const response = await withNetworkRetry(
      async () => {
        try {
          return await axios.post<OpenAIImageResponse>(endpoint, form, {
            headers: {
              Authorization: `Bearer ${apiKey}`,
            },
            timeout: EDIT_TIMEOUT_MS,
            maxBodyLength: Infinity,
            maxContentLength: Infinity,
            validateStatus: () => true,
          })
        } catch (err) {
          wrapAxiosNetworkError(err)
        }
      },
      { attempts: 3, baseDelayMs: 3_000 }
    )

    if (response.status < 200 || response.status >= 300) {
      throw mapOpenAIFailure(response.status, response.data ?? {})
    }

    return decodeOpenAIImageResponse(response.data ?? {})
  }
}
