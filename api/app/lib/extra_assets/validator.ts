import { ValidationError } from '@vinejs/vine'
import {
  EXTRA_ASSET_MAX_FILES,
  EXTRA_ASSETS_EDITOR_VERSION,
  EXTRA_ASSETS_SCHEMA_VERSION,
  MOCKUP_ASSET_FACES,
  MOCKUP_ASSET_KINDS,
  type ExtraAssetClientInputV1,
  type ExtraAssetsClientDocumentV1,
  type ExtraAssetsDocumentV1,
  type MockupAssetFace,
  type MockupAssetKind,
} from '#lib/extra_assets/types'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function isKind(value: unknown): value is MockupAssetKind {
  return typeof value === 'string' && (MOCKUP_ASSET_KINDS as readonly string[]).includes(value)
}

function isFace(value: unknown): value is MockupAssetFace {
  return typeof value === 'string' && (MOCKUP_ASSET_FACES as readonly string[]).includes(value)
}

function fail(field: string, message: string, rule = 'extra_assets'): never {
  throw new ValidationError([{ field, message, rule }])
}

export function parseExtraAssetsClientDocument(
  raw: unknown,
  maxFiles = EXTRA_ASSET_MAX_FILES
): ExtraAssetsClientDocumentV1 | null {
  if (raw === null || raw === undefined) return null
  if (!isRecord(raw)) fail('extraAssets', 'extraAssets deve ser um objeto JSON.')

  const assetsRaw = raw.assets
  if (!Array.isArray(assetsRaw)) fail('extraAssets.assets', 'extraAssets.assets deve ser uma lista.')
  if (assetsRaw.length === 0) return null
  if (assetsRaw.length > maxFiles) {
    fail('extraAssets.assets', `No máximo ${maxFiles} assets extras por geração.`)
  }

  const coordinateSpaceRaw = isRecord(raw.coordinateSpace) ? raw.coordinateSpace : {}
  const coordinateSpace = {
    width: Math.max(1, Math.round(clampNumber(coordinateSpaceRaw.width, 1, 8192, 1000))),
    height: Math.max(1, Math.round(clampNumber(coordinateSpaceRaw.height, 1, 8192, 1000))),
  }

  const seenKeys = new Set<string>()
  const seenIds = new Set<string>()
  const assets: ExtraAssetClientInputV1[] = assetsRaw.map((item, index) => {
    if (!isRecord(item)) fail(`extraAssets.assets.${index}`, 'Asset extra inválido.')
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `asset-${index + 1}`
    const clientUploadKey =
      typeof item.clientUploadKey === 'string' && item.clientUploadKey.trim()
        ? item.clientUploadKey.trim()
        : fail(`extraAssets.assets.${index}.clientUploadKey`, 'clientUploadKey é obrigatório.')
    if (seenIds.has(id)) fail(`extraAssets.assets.${index}.id`, 'id de asset duplicado.')
    if (seenKeys.has(clientUploadKey)) {
      fail(`extraAssets.assets.${index}.clientUploadKey`, 'clientUploadKey duplicado.')
    }
    seenIds.add(id)
    seenKeys.add(clientUploadKey)

    if (!isKind(item.kind)) {
      fail(`extraAssets.assets.${index}.kind`, 'Tipo de asset inválido.')
    }

    const placementRaw = isRecord(item.placement) ? item.placement : {}
    if (!isFace(placementRaw.face)) {
      fail(`extraAssets.assets.${index}.placement.face`, 'Face do asset inválida.')
    }

    const instruction =
      typeof item.instruction === 'string' ? item.instruction.trim().slice(0, 500) : undefined

    return {
      id,
      clientUploadKey,
      kind: item.kind,
      placement: {
        face: placementRaw.face,
        xRatio: clampNumber(placementRaw.xRatio, 0, 1, 0.35),
        yRatio: clampNumber(placementRaw.yRatio, 0, 1, 0.35),
        widthRatio: clampNumber(placementRaw.widthRatio, 0.04, 1, 0.18),
        heightRatio: clampNumber(placementRaw.heightRatio, 0.04, 1, 0.18),
        rotationDeg: clampNumber(placementRaw.rotationDeg, -180, 180, 0),
      },
      zIndex: Math.round(clampNumber(item.zIndex, 0, 99, index)),
      opacity: clampNumber(item.opacity, 0.1, 1, 1),
      instruction: instruction || undefined,
    }
  })

  return {
    schemaVersion: EXTRA_ASSETS_SCHEMA_VERSION,
    editorVersion: EXTRA_ASSETS_EDITOR_VERSION,
    coordinateSpace,
    assets,
  }
}

export function extraAssetsDocumentFromStored(raw: unknown): ExtraAssetsDocumentV1 | null {
  if (!isRecord(raw) || !Array.isArray(raw.assets) || raw.assets.length === 0) return null
  return raw as ExtraAssetsDocumentV1
}
