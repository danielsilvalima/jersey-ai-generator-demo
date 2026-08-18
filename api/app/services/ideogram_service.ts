import { Blob } from 'node:buffer'
import env from '#start/env'
import axios from 'axios'
import {
  IDEOGRAM_NEGATIVE_PROMPT_BASE,
  IDEOGRAM_NEGATIVE_PROMPT_SPORTS,
} from '#lib/prompt_builder'
import { prepareReferenceImageForMotor } from '#lib/reference_image_prep'
import type { ImageMotorReferenceOptions } from '#lib/image_motor_types'
import type { BrandPalette } from '#models/art_generation'

type IdeogramRenderingSpeed = 'TURBO' | 'DEFAULT' | 'QUALITY'

export type IdeogramGenerateOptions = {
  /** Brief de uniforme esportivo → folha 4 painéis */
  sportsJersey?: boolean
  /** Até 3 imagens (referência, logo, etc.) — style_reference_images */
  styleReferencePngs?: Buffer[]
}

const GENERATE_URL = 'https://api.ideogram.ai/v1/ideogram-v3/generate'
const GENERATE_TRANSPARENT_URL = 'https://api.ideogram.ai/v1/ideogram-v3/generate-transparent'

type IdeogramImageResult = {
  url?: string
  is_image_safe?: boolean
}

type IdeogramGenerateResponse = {
  data?: IdeogramImageResult[]
  error?: string
  message?: string
  detail?: string
}

function extractIdeogramDetail(body: IdeogramGenerateResponse): string | undefined {
  if (typeof body.error === 'string' && body.error.trim()) return body.error.trim()
  if (typeof body.message === 'string' && body.message.trim()) return body.message.trim()
  if (typeof body.detail === 'string' && body.detail.trim()) return body.detail.trim()
  return undefined
}

/** HTTP status for our API — never forward Ideogram 401 (client treats it as logout). */
export function httpStatusForIdeogramError(err: IdeogramError): number {
  if (err.statusCode === 401) return 502
  if (err.statusCode === 402) return 402
  if (err.statusCode === 422) return 422
  if (err.statusCode === 429) return 429
  return err.statusCode ?? 502
}

export class IdeogramError extends Error {
  readonly statusCode?: number
  readonly code?: string

  constructor(message: string, statusCode?: number, code?: string) {
    super(message)
    this.name = 'IdeogramError'
    this.statusCode = statusCode
    this.code = code
  }
}

function mapIdeogramFailure(status: number, body: IdeogramGenerateResponse): IdeogramError {
  const detail = extractIdeogramDetail(body)

  if (status === 401) {
    return new IdeogramError(
      detail ??
        'Chave Ideogram inválida ou revogada. Gere uma nova em ideogram.ai/platform/api-keys e atualize IDEOGRAM_API_KEY no api/.env.',
      401,
      'invalid_api_key'
    )
  }
  if (status === 402) {
    return new IdeogramError(
      'Saldo insuficiente na conta API do Ideogram. Em ideogram.ai/platform/api-keys, clique em Add credits (ou aguarde a recarga automática após cadastrar o pagamento).',
      402,
      'insufficient_balance'
    )
  }
  if (status === 422) {
    return new IdeogramError(
      detail ?? 'Prompt rejeitado pelo filtro de segurança do Ideogram. Ajuste o texto e tente novamente.',
      422,
      'safety_rejected'
    )
  }
  if (status === 429) {
    return new IdeogramError(
      'Limite de requisições do Ideogram atingido. Aguarde alguns segundos e tente novamente.',
      429,
      'rate_limited'
    )
  }

  return new IdeogramError(
    detail ?? `Ideogram retornou HTTP ${status} ao gerar a arte.`,
    status >= 400 && status < 600 ? status : 502,
    'ideogram_error'
  )
}

function resolveRenderingSpeed(sportsJersey: boolean): IdeogramRenderingSpeed {
  const configured = env.get('IDEOGRAM_RENDERING_SPEED')
  if (configured) {
    const raw = configured.toUpperCase()
    if (raw === 'TURBO' || raw === 'QUALITY') return raw
    return 'DEFAULT'
  }
  return sportsJersey ? 'QUALITY' : 'DEFAULT'
}

function resolveAspectRatio(sportsJersey: boolean): string {
  return sportsJersey ? '3x2' : '1x1'
}

function resolveStyleType(styleReferencePngs: Buffer[] | undefined, sportsJersey: boolean): string {
  const hasStyleRefs = (styleReferencePngs ?? []).some((b) => b.length > 0)
  // Com style_reference_images a API exige AUTO ou GENERAL — DESIGN retorna 400.
  if (hasStyleRefs) return 'GENERAL'
  return sportsJersey ? 'DESIGN' : 'GENERAL'
}

function buildGenerateForm(prompt: string, options: IdeogramGenerateOptions = {}): FormData {
  const sportsJersey = options.sportsJersey === true
  const styleRefs = options.styleReferencePngs ?? []
  const form = new FormData()
  form.append('prompt', prompt)
  form.append('rendering_speed', resolveRenderingSpeed(sportsJersey))
  form.append('style_type', resolveStyleType(styleRefs, sportsJersey))
  form.append('magic_prompt', 'OFF')
  form.append(
    'negative_prompt',
    sportsJersey ? IDEOGRAM_NEGATIVE_PROMPT_SPORTS : IDEOGRAM_NEGATIVE_PROMPT_BASE
  )
  form.append('aspect_ratio', resolveAspectRatio(sportsJersey))
  form.append('num_images', '1')

  for (const ref of styleRefs.slice(0, 3)) {
    if (ref.length > 0) {
      form.append(
        'style_reference_images',
        new Blob([new Uint8Array(ref)], { type: 'image/png' }),
        'style-reference.png'
      )
    }
  }

  return form
}

function resolveEndpoint(sportsJersey: boolean): string {
  return sportsJersey ? GENERATE_URL : GENERATE_TRANSPARENT_URL
}

export default class IdeogramService {
  async generateArtPng(
    prompt: string,
    _palette: BrandPalette,
    options: IdeogramGenerateOptions = {}
  ): Promise<Buffer> {
    const apiKey = env.get('IDEOGRAM_API_KEY')?.trim() ?? ''
    if (!apiKey) {
      throw new IdeogramError(
        'IDEOGRAM_API_KEY ausente. Configure a chave em api/.env.',
        502,
        'missing_api_key'
      )
    }

    const sportsJersey = options.sportsJersey === true
    const form = buildGenerateForm(prompt, options)
    const endpoint = resolveEndpoint(sportsJersey)

    console.log('\n========== [V2] Ideogram generate — payload (pré-envio) ==========')
    console.log(
      JSON.stringify(
        {
          endpoint,
          method: 'POST',
          prompt,
          aspect_ratio: resolveAspectRatio(sportsJersey),
          rendering_speed: resolveRenderingSpeed(sportsJersey),
          style_type: resolveStyleType(options.styleReferencePngs, sportsJersey),
          style_reference_images: (options.styleReferencePngs ?? []).map((b, i) => ({
            index: i + 1,
            bytes: b.length,
          })),
        },
        null,
        2
      )
    )
    console.log('==================================================================\n')

    let response
    try {
      response = await axios.post<IdeogramGenerateResponse>(endpoint, form, {
        headers: { 'Api-Key': apiKey },
        timeout: 120_000,
        validateStatus: () => true,
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      throw new IdeogramError(`Falha de rede ao chamar Ideogram: ${message}`, 502, 'network_error')
    }

    if (response.status < 200 || response.status >= 300) {
      throw mapIdeogramFailure(response.status, response.data ?? {})
    }

    const imageUrl = response.data?.data?.[0]?.url
    if (!imageUrl) {
      throw new IdeogramError('Ideogram não retornou URL da imagem gerada.', 502, 'missing_image_url')
    }

    try {
      const imageResponse = await axios.get<ArrayBuffer>(imageUrl, {
        responseType: 'arraybuffer',
        timeout: 60_000,
        validateStatus: (s) => s >= 200 && s < 300,
      })
      return Buffer.from(imageResponse.data)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      throw new IdeogramError(`Falha ao baixar imagem do Ideogram: ${message}`, 502, 'download_error')
    }
  }

  /** Referência (+ logo opcional) via style_reference_images + mesmo prompt visual. */
  async generateMockupFromReference(
    referencePng: Buffer,
    prompt: string,
    palette: BrandPalette,
    options: ImageMotorReferenceOptions = {}
  ): Promise<Buffer> {
    const preparedReference = await prepareReferenceImageForMotor(referencePng)
    const styleReferencePngs = [preparedReference]

    if (options.printShopLogoPng && options.printShopLogoPng.length > 0) {
      styleReferencePngs.push(await prepareReferenceImageForMotor(options.printShopLogoPng))
    }

    return this.generateArtPng(prompt, palette, {
      sportsJersey: true,
      styleReferencePngs,
    })
  }
}
