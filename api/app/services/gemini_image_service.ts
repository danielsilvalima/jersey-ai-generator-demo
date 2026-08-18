import env from '#start/env'
import { withNetworkRetry } from '#lib/http_retry'
import { prepareReferenceImageForMotor, prepareLogoImageForMotor } from '#lib/reference_image_prep'
import { resolveGeminiImageModel } from '#lib/image_motor_config'
import type { BrandPalette } from '#models/art_generation'
import axios from 'axios'
import type {
  ImageMotorReferenceOptions,
  PresentationMockupImages,
  CatalogCompositeImages,
  CatalogCompositeV2Images,
} from '#lib/image_motor_types'

const GENERATE_URL = 'https://generativelanguage.googleapis.com/v1beta/models'

export type GeminiImageGenerateOptions = {
  sportsJersey?: boolean
}

type GeminiInlineData = {
  mimeType?: string
  data?: string
}

type GeminiPart = {
  text?: string
  inlineData?: GeminiInlineData
}

type GeminiGenerateResponse = {
  candidates?: Array<{
    content?: { parts?: GeminiPart[] }
    finishReason?: string
  }>
  error?: { message?: string; code?: number; status?: string }
}

export class GeminiImageError extends Error {
  readonly statusCode?: number
  readonly code?: string

  constructor(message: string, statusCode?: number, code?: string) {
    super(message)
    this.name = 'GeminiImageError'
    this.statusCode = statusCode
    this.code = code
  }
}

/** Frente+costas lado a lado — alinhado ao layout do gemini.google.com */
function resolveAspectRatio(sportsJersey: boolean): string {
  const configured = env.get('GEMINI_IMAGE_ASPECT_RATIO')?.trim()
  if (configured) return configured
  return sportsJersey ? '3:2' : '1:1'
}

function resolveImageSize(): string | undefined {
  const configured = env.get('GEMINI_IMAGE_SIZE')?.trim()
  return configured || undefined
}

function extractImageBase64(body: GeminiGenerateResponse): string | null {
  for (const candidate of body.candidates ?? []) {
    for (const part of candidate.content?.parts ?? []) {
      const data = part.inlineData?.data
      if (data?.trim()) return data.trim()
    }
  }
  return null
}

function mapGeminiFailure(status: number, body: GeminiGenerateResponse): GeminiImageError {
  const detail = body.error?.message?.trim()

  if (status === 401 || status === 403) {
    return new GeminiImageError(
      detail ?? 'Gemini API key invalid or unauthorized.',
      status,
      'invalid_api_key'
    )
  }
  if (status === 429) {
    return new GeminiImageError(
      'Gemini rate limit exceeded (free tier or quota).',
      429,
      'rate_limited'
    )
  }
  if (status === 400) {
    return new GeminiImageError(
      detail ?? 'Prompt rejected or invalid for Gemini.',
      400,
      'invalid_request'
    )
  }

  return new GeminiImageError(
    detail ?? `Gemini returned HTTP ${status} while generating image.`,
    status >= 400 && status < 600 ? status : 502,
    'gemini_error'
  )
}

function buildPayload(prompt: string, sportsJersey: boolean) {
  const imageConfig: Record<string, string> = {
    aspectRatio: resolveAspectRatio(sportsJersey),
  }
  const size = resolveImageSize()
  if (size) imageConfig.imageSize = size

  return {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig,
    },
  }
}

function buildReferencePayload(
  referencePng: Buffer,
  prompt: string,
  printShopLogoPng?: Buffer
) {
  const imageConfig: Record<string, string> = {
    aspectRatio: env.get('GEMINI_IMAGE_ASPECT_RATIO')?.trim() || '3:2',
  }
  const size = resolveImageSize()
  if (size) imageConfig.imageSize = size

  const parts: GeminiPart[] = [
    {
      inlineData: {
        mimeType: 'image/png',
        data: referencePng.toString('base64'),
      },
    },
  ]

  if (printShopLogoPng && printShopLogoPng.length > 0) {
    parts.push({
      inlineData: {
        mimeType: 'image/png',
        data: printShopLogoPng.toString('base64'),
      },
    })
  }

  parts.push({ text: prompt })

  return {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig,
    },
  }
}

function buildPresentationPayload(images: PresentationMockupImages, prompt: string) {
  const imageConfig: Record<string, string> = {
    aspectRatio: env.get('GEMINI_IMAGE_ASPECT_RATIO')?.trim() || '3:2',
  }
  const size = resolveImageSize()
  if (size) imageConfig.imageSize = size

  const parts: GeminiPart[] = [
    {
      inlineData: {
        mimeType: 'image/png',
        data: images.mockupBasePng.toString('base64'),
      },
    },
    {
      inlineData: {
        mimeType: 'image/png',
        data: images.designReferencePng.toString('base64'),
      },
    },
    {
      inlineData: {
        mimeType: 'image/png',
        data: images.printShopLogoPng.toString('base64'),
      },
    },
    { text: prompt },
  ]

  return {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig,
    },
  }
}

function buildCatalogCompositePayload(images: CatalogCompositeImages, prompt: string) {
  const imageConfig: Record<string, string> = {
    aspectRatio: env.get('GEMINI_IMAGE_ASPECT_RATIO')?.trim() || '3:2',
  }
  const size = resolveImageSize()
  if (size) imageConfig.imageSize = size

  // Ordem: mockup → logo → referencia → gabarito
  const parts: GeminiPart[] = [
    {
      inlineData: {
        mimeType: 'image/png',
        data: images.mockupBasePng.toString('base64'),
      },
    },
    {
      inlineData: {
        mimeType: 'image/png',
        data: images.printShopLogoPng.toString('base64'),
      },
    },
    {
      inlineData: {
        mimeType: 'image/png',
        data: images.designReferencePng.toString('base64'),
      },
    },
    {
      inlineData: {
        mimeType: 'image/png',
        data: images.gabaritoPng.toString('base64'),
      },
    },
    { text: prompt },
  ]

  return {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig,
    },
  }
}

function buildCatalogCompositeV2Payload(images: CatalogCompositeV2Images, prompt: string) {
  const imageConfig: Record<string, string> = {
    aspectRatio: env.get('GEMINI_IMAGE_ASPECT_RATIO')?.trim() || '3:2',
  }
  const size = resolveImageSize()
  if (size) imageConfig.imageSize = size

  // Ordem: mockup → logo → referencia → fundo
  const parts: GeminiPart[] = [
    {
      inlineData: {
        mimeType: 'image/png',
        data: images.mockupBasePng.toString('base64'),
      },
    },
    {
      inlineData: {
        mimeType: 'image/png',
        data: images.printShopLogoPng.toString('base64'),
      },
    },
    {
      inlineData: {
        mimeType: 'image/png',
        data: images.designReferencePng.toString('base64'),
      },
    },
    {
      inlineData: {
        mimeType: 'image/png',
        data: images.mockupBackgroundPng.toString('base64'),
      },
    },
    { text: prompt },
  ]

  return {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig,
    },
  }
}

export default class GeminiImageService {
  async generateArtPng(prompt: string, options: GeminiImageGenerateOptions = {}): Promise<Buffer> {
    const apiKey = env.get('GEMINI_API_KEY')?.trim() ?? ''
    if (!apiKey) {
      throw new GeminiImageError('GEMINI_API_KEY missing.', 502, 'missing_api_key')
    }

    const model = resolveGeminiImageModel()
    const sportsJersey = options.sportsJersey === true
    const url = `${GENERATE_URL}/${model}:generateContent`

    const response = await this.postGenerate(url, apiKey, buildPayload(prompt, sportsJersey))

    if (response.status < 200 || response.status >= 300) {
      throw mapGeminiFailure(response.status, response.data ?? {})
    }

    const b64 = extractImageBase64(response.data ?? {})
    if (!b64) {
      const finish = response.data?.candidates?.[0]?.finishReason
      throw new GeminiImageError(
        finish
          ? `Gemini returned no image (finishReason: ${finish}).`
          : 'Gemini returned no image in response.',
        502,
        'missing_image'
      )
    }

    return Buffer.from(b64, 'base64')
  }

  /** Reference image + prompt → product artwork (multimodal generateContent). */
  async generateMockupFromReference(
    referencePng: Buffer,
    prompt: string,
    _palette?: BrandPalette,
    options: ImageMotorReferenceOptions = {}
  ): Promise<Buffer> {
    const apiKey = env.get('GEMINI_API_KEY')?.trim() ?? ''
    if (!apiKey) {
      throw new GeminiImageError('GEMINI_API_KEY missing.', 502, 'missing_api_key')
    }

    const preparedReference = await prepareReferenceImageForMotor(referencePng)
    const preparedLogo = options.printShopLogoPng
      ? await prepareReferenceImageForMotor(options.printShopLogoPng)
      : undefined
    const model = resolveGeminiImageModel()
    const url = `${GENERATE_URL}/${model}:generateContent`
    const payload = buildReferencePayload(preparedReference, prompt, preparedLogo)

    console.log('\n========== [V2] Gemini generateContent — payload (pré-envio) ==========')
    console.log(
      JSON.stringify(
        {
          endpoint: url,
          method: 'POST',
          model,
          prompt,
          imageConfig: payload.generationConfig.imageConfig,
          images: [
            {
              mimeType: 'image/png',
              role: 'reference',
              bytesPrepared: preparedReference.length,
              bytesOriginal: referencePng.length,
            },
            preparedLogo
              ? {
                  mimeType: 'image/png',
                  role: 'print-shop-logo',
                  bytesPrepared: preparedLogo.length,
                  bytesOriginal: options.printShopLogoPng!.length,
                }
              : null,
          ].filter(Boolean),
          headers: { 'x-goog-api-key': '***' },
        },
        null,
        2
      )
    )
    console.log('======================================================================\n')

    const response = await withNetworkRetry(
      async () => this.postGenerate(url, apiKey, payload),
      { attempts: 3, baseDelayMs: 3_000 }
    )

    if (response.status < 200 || response.status >= 300) {
      throw mapGeminiFailure(response.status, response.data ?? {})
    }

    const b64 = extractImageBase64(response.data ?? {})
    if (!b64) {
      const finish = response.data?.candidates?.[0]?.finishReason
      throw new GeminiImageError(
        finish
          ? `Gemini returned no image (finishReason: ${finish}).`
          : 'Gemini returned no image in response.',
        502,
        'missing_image'
      )
    }

    return Buffer.from(b64, 'base64')
  }

  async generatePresentationMockup(
    prompt: string,
    _palette: BrandPalette,
    images: PresentationMockupImages
  ): Promise<Buffer> {
    const apiKey = env.get('GEMINI_API_KEY')?.trim() ?? ''
    if (!apiKey) {
      throw new GeminiImageError('GEMINI_API_KEY missing.', 502, 'missing_api_key')
    }

    const preparedImages: PresentationMockupImages = {
      mockupBasePng: await prepareReferenceImageForMotor(images.mockupBasePng),
      designReferencePng: await prepareReferenceImageForMotor(images.designReferencePng),
      printShopLogoPng: await prepareReferenceImageForMotor(images.printShopLogoPng),
    }
    const model = resolveGeminiImageModel()
    const url = `${GENERATE_URL}/${model}:generateContent`
    const payload = buildPresentationPayload(preparedImages, prompt)

    console.log('\n========== [3D] Image engine presentation mockup payload ==========')
    console.log(
      JSON.stringify(
        {
          endpoint: url,
          method: 'POST',
          model,
          imageConfig: payload.generationConfig.imageConfig,
          images: [
            { filename: 'mockup3d.jpeg', role: 'mockup_base', bytes: preparedImages.mockupBasePng.length },
            {
              filename: 'referencia.jpeg',
              role: 'design_reference',
              bytes: preparedImages.designReferencePng.length,
            },
            { filename: 'logo.jpeg', role: 'print_shop_logo', bytes: preparedImages.printShopLogoPng.length },
          ],
          headers: { 'x-goog-api-key': '***' },
        },
        null,
        2
      )
    )
    console.log('==================================================================\n')

    const response = await withNetworkRetry(
      async () => this.postGenerate(url, apiKey, payload),
      { attempts: 3, baseDelayMs: 3_000 }
    )

    if (response.status < 200 || response.status >= 300) {
      throw mapGeminiFailure(response.status, response.data ?? {})
    }

    const b64 = extractImageBase64(response.data ?? {})
    if (!b64) {
      const finish = response.data?.candidates?.[0]?.finishReason
      throw new GeminiImageError(
        finish
          ? `Gemini returned no image (finishReason: ${finish}).`
          : 'Gemini returned no image in response.',
        502,
        'missing_image'
      )
    }

    return Buffer.from(b64, 'base64')
  }

  async generateCatalogComposite(
    prompt: string,
    _palette: BrandPalette,
    images: CatalogCompositeImages
  ): Promise<Buffer> {
    const apiKey = env.get('GEMINI_API_KEY')?.trim() ?? ''
    if (!apiKey) {
      throw new GeminiImageError('GEMINI_API_KEY missing.', 502, 'missing_api_key')
    }

    const preparedImages: CatalogCompositeImages = {
      mockupBasePng: await prepareReferenceImageForMotor(images.mockupBasePng),
      designReferencePng: await prepareReferenceImageForMotor(images.designReferencePng),
      printShopLogoPng: await prepareLogoImageForMotor(images.printShopLogoPng),
      gabaritoPng: await prepareReferenceImageForMotor(images.gabaritoPng),
    }
    const model = resolveGeminiImageModel()
    const url = `${GENERATE_URL}/${model}:generateContent`
    const payload = buildCatalogCompositePayload(preparedImages, prompt)

    console.log('\n========== [V1] Gemini catalog composite payload ==========')
    console.log(
      JSON.stringify(
        {
          endpoint: url,
          method: 'POST',
          model,
          imageConfig: payload.generationConfig.imageConfig,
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
          headers: { 'x-goog-api-key': '***' },
        },
        null,
        2
      )
    )
    console.log('--- prompt completo (Gemini) ---')
    console.log(prompt)
    console.log('==========================================================\n')

    const response = await withNetworkRetry(
      async () => this.postGenerate(url, apiKey, payload),
      { attempts: 3, baseDelayMs: 3_000 }
    )

    if (response.status < 200 || response.status >= 300) {
      throw mapGeminiFailure(response.status, response.data ?? {})
    }

    const b64 = extractImageBase64(response.data ?? {})
    if (!b64) {
      const finish = response.data?.candidates?.[0]?.finishReason
      throw new GeminiImageError(
        finish
          ? `Gemini returned no image (finishReason: ${finish}).`
          : 'Gemini returned no image in response.',
        502,
        'missing_image'
      )
    }

    return Buffer.from(b64, 'base64')
  }

  async generateCatalogCompositeV2(
    prompt: string,
    _palette: BrandPalette,
    images: CatalogCompositeV2Images
  ): Promise<Buffer> {
    const apiKey = env.get('GEMINI_API_KEY')?.trim() ?? ''
    if (!apiKey) {
      throw new GeminiImageError('GEMINI_API_KEY missing.', 502, 'missing_api_key')
    }

    const preparedImages: CatalogCompositeV2Images = {
      mockupBasePng: await prepareReferenceImageForMotor(images.mockupBasePng),
      designReferencePng: await prepareReferenceImageForMotor(images.designReferencePng),
      printShopLogoPng: await prepareLogoImageForMotor(images.printShopLogoPng),
      mockupBackgroundPng: await prepareReferenceImageForMotor(images.mockupBackgroundPng),
    }
    const model = resolveGeminiImageModel()
    const url = `${GENERATE_URL}/${model}:generateContent`
    const payload = buildCatalogCompositeV2Payload(preparedImages, prompt)

    console.log('\n========== [V2] Gemini catalog composite payload ==========')
    console.log(
      JSON.stringify(
        {
          endpoint: url,
          method: 'POST',
          model,
          imageConfig: payload.generationConfig.imageConfig,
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
          headers: { 'x-goog-api-key': '***' },
        },
        null,
        2
      )
    )
    console.log('--- prompt completo (Gemini V2) ---')
    console.log(prompt)
    console.log('==========================================================\n')

    const response = await withNetworkRetry(
      async () => this.postGenerate(url, apiKey, payload),
      { attempts: 3, baseDelayMs: 3_000 }
    )

    if (response.status < 200 || response.status >= 300) {
      throw mapGeminiFailure(response.status, response.data ?? {})
    }

    const b64 = extractImageBase64(response.data ?? {})
    if (!b64) {
      const finish = response.data?.candidates?.[0]?.finishReason
      throw new GeminiImageError(
        finish
          ? `Gemini returned no image (finishReason: ${finish}).`
          : 'Gemini returned no image in response.',
        502,
        'missing_image'
      )
    }

    return Buffer.from(b64, 'base64')
  }

  private async postGenerate(
    url: string,
    apiKey: string,
    payload:
      | ReturnType<typeof buildPayload>
      | ReturnType<typeof buildReferencePayload>
      | ReturnType<typeof buildPresentationPayload>
      | ReturnType<typeof buildCatalogCompositePayload>
      | ReturnType<typeof buildCatalogCompositeV2Payload>
  ) {
    try {
      return await axios.post<GeminiGenerateResponse>(url, payload, {
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        timeout: 180_000,
        validateStatus: () => true,
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      throw new GeminiImageError(`Network error calling Gemini: ${message}`, 502, 'network_error')
    }
  }
}
