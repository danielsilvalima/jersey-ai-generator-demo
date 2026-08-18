import type { ExtraAssetsDocumentV1 } from '#lib/extra_assets/types'
import { extraAssetsDocumentFromStored } from '#lib/extra_assets/validator'

export function extraAssetsFromGeneration(raw: unknown): ExtraAssetsDocumentV1 | null {
  return extraAssetsDocumentFromStored(raw)
}

export function hasExtraAssets(raw: unknown): boolean {
  const doc = extraAssetsFromGeneration(raw)
  return Boolean(doc && doc.assets.length > 0)
}
