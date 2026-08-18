import type { MultipartFile } from '@adonisjs/core/bodyparser'
import type { HttpContext } from '@adonisjs/core/http'
import { ValidationError } from '@vinejs/vine'
import {
  createArtGenerationValidator,
  type CreateArtGenerationPayload,
} from '#validators/art_generation'
import { normalizeBrandPaletteInput } from '#lib/brand_palette'
import { parseExtraAssetsClientDocument } from '#lib/extra_assets/validator'
import { extraAssetMaxFiles, isMockupExtraAssetsEnabled } from '#lib/extra_assets/feature_flag'
import type { ExtraAssetsClientDocumentV1 } from '#lib/extra_assets/types'

export type ParsedGenerationRequest = {
  payload: CreateArtGenerationPayload
  referenceFiles: MultipartFile[]
  printShopLogoFile: MultipartFile | null
  mockup3dReferenceFile: MultipartFile | null
  extraAssetFiles: MultipartFile[]
  extraAssetsClient: ExtraAssetsClientDocumentV1 | null
}

function extraAssetsFromPayload(parsed: unknown): ExtraAssetsClientDocumentV1 | null {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  const extra = (parsed as { extraAssets?: unknown }).extraAssets
  return parseExtraAssetsClientDocument(extra, extraAssetMaxFiles())
}

export async function parseGenerationRequest(
  request: HttpContext['request']
): Promise<ParsedGenerationRequest> {
  const contentType = request.header('content-type') ?? ''

  if (contentType.includes('multipart/form-data')) {
    const raw = request.input('payload')
    if (typeof raw !== 'string' || !raw.trim()) {
      throw new ValidationError([
        {
          field: 'payload',
          message: 'Campo payload é obrigatório em requisições multipart.',
          rule: 'required',
        },
      ])
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      throw new ValidationError([
        {
          field: 'payload',
          message: 'Campo payload deve ser JSON válido.',
          rule: 'json',
        },
      ])
    }
    const extraAssetsClient = extraAssetsFromPayload(parsed)
    if (extraAssetsClient && !isMockupExtraAssetsEnabled()) {
      throw new ValidationError([
        {
          field: 'extraAssets',
          message: 'Assets extras no mockup 3D estão desligados neste ambiente.',
          rule: 'extra_assets_disabled',
        },
      ])
    }
    const payload = await createArtGenerationValidator.validate(parsed)
    payload.brandPalette = normalizeBrandPaletteInput(payload.brandPalette)
    const referenceFiles = request.files('references', {
      size: '10mb',
      extnames: ['png', 'jpg', 'jpeg', 'svg', 'pdf'],
    })
    const printShopLogoCandidates = request.files('printShopLogo', {
      size: '10mb',
      extnames: ['png', 'jpg', 'jpeg', 'svg'],
    })
    const printShopLogoFile =
      printShopLogoCandidates?.find((f) => f.isValid) ?? printShopLogoCandidates?.[0] ?? null
    const mockup3dCandidates = request.files('mockup3dReference', {
      size: '10mb',
      extnames: ['png', 'jpg', 'jpeg', 'webp'],
    })
    const mockup3dReferenceFile =
      mockup3dCandidates?.find((f) => f.isValid) ?? mockup3dCandidates?.[0] ?? null
    const extraAssetFiles = request.files('extraAssetFiles', {
      size: '10mb',
      extnames: ['png', 'jpg', 'jpeg', 'webp'],
    })
    return {
      payload,
      referenceFiles: referenceFiles ?? [],
      printShopLogoFile: printShopLogoFile?.isValid ? printShopLogoFile : null,
      mockup3dReferenceFile: mockup3dReferenceFile?.isValid ? mockup3dReferenceFile : null,
      extraAssetFiles: extraAssetFiles ?? [],
      extraAssetsClient,
    }
  }

  const jsonBody = request.body()
  const extraAssetsClient = extraAssetsFromPayload(jsonBody)
  if (extraAssetsClient && !isMockupExtraAssetsEnabled()) {
    throw new ValidationError([
      {
        field: 'extraAssets',
        message: 'Assets extras no mockup 3D estão desligados neste ambiente.',
        rule: 'extra_assets_disabled',
      },
    ])
  }
  const payload = await request.validateUsing(createArtGenerationValidator)
  payload.brandPalette = normalizeBrandPaletteInput(payload.brandPalette)
  return {
    payload,
    referenceFiles: [],
    printShopLogoFile: null,
    mockup3dReferenceFile: null,
    extraAssetFiles: [],
    extraAssetsClient,
  }
}

/** Empty POST (retry in-place) has no body; multipart/JSON with payload is parsed. */
export async function tryParseGenerationRequest(
  request: HttpContext['request']
): Promise<ParsedGenerationRequest | null> {
  const contentType = request.header('content-type') ?? ''
  if (contentType.includes('multipart/form-data')) {
    const raw = request.input('payload')
    if (typeof raw !== 'string' || !raw.trim()) return null
    return parseGenerationRequest(request)
  }
  if (contentType.includes('application/json')) {
    const body = request.body()
    if (!body || typeof body !== 'object' || Array.isArray(body)) return null
    if (Object.keys(body as object).length === 0) return null
    return parseGenerationRequest(request)
  }
  return null
}
