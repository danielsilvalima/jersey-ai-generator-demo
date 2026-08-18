export const EXTRA_ASSETS_SCHEMA_VERSION = 1 as const
export const EXTRA_ASSETS_EDITOR_VERSION = 'mockup-assets-v1' as const
export const PIPELINE_VERSION_MOCKUP_ASSETS_V1 = 'mockup-assets-v1' as const

export const OUTPUT_MODE_CATALOG_COMPOSITE_V3 = 'catalog_composite_v3' as const
export const OUTPUT_MODE_CATALOG_COMPOSITE_TEE_V3 = 'catalog_composite_tee_v3' as const

export const MOCKUP_ASSET_KINDS = ['sponsor', 'mascot', 'crest', 'patch', 'custom'] as const
export type MockupAssetKind = (typeof MOCKUP_ASSET_KINDS)[number]

export const MOCKUP_ASSET_FACES = ['front', 'back', 'sleeve_l', 'sleeve_r'] as const
export type MockupAssetFace = (typeof MOCKUP_ASSET_FACES)[number]

export const GENERATION_STEP_KEYS = [
  'ingest_assets',
  'base_composite',
  'split_regions',
  'mockup_asset_pass',
  'quality_gate',
  'recompose',
] as const
export type GenerationStepKey = (typeof GENERATION_STEP_KEYS)[number]

export const GENERATION_STEP_STATUSES = [
  'pending',
  'processing',
  'completed',
  'failed',
  'skipped',
] as const
export type GenerationStepStatus = (typeof GENERATION_STEP_STATUSES)[number]

export type MockupAssetPlacement = {
  face: MockupAssetFace
  xRatio: number
  yRatio: number
  widthRatio: number
  heightRatio: number
  rotationDeg: number
}

export type MockupAssetFileMeta = {
  filename: string
  relativePath: string
  mime: string
  sha256: string
  width: number
  height: number
}

export type MockupAssetV1 = {
  id: string
  clientUploadKey: string
  kind: MockupAssetKind
  file: MockupAssetFileMeta
  placement: MockupAssetPlacement
  zIndex: number
  opacity: number
  instruction?: string
  usage: 'mockup3d'
}

export type ExtraAssetsDocumentV1 = {
  schemaVersion: typeof EXTRA_ASSETS_SCHEMA_VERSION
  editorVersion: typeof EXTRA_ASSETS_EDITOR_VERSION
  coordinateSpace: {
    width: number
    height: number
  }
  assets: MockupAssetV1[]
}

/** Payload do cliente: metadados de arquivo são preenchidos pelo backend. */
export type ExtraAssetClientInputV1 = {
  id: string
  clientUploadKey: string
  kind: MockupAssetKind
  placement: MockupAssetPlacement
  zIndex: number
  opacity: number
  instruction?: string
}

export type ExtraAssetsClientDocumentV1 = {
  schemaVersion: typeof EXTRA_ASSETS_SCHEMA_VERSION
  editorVersion: typeof EXTRA_ASSETS_EDITOR_VERSION
  coordinateSpace: {
    width: number
    height: number
  }
  assets: ExtraAssetClientInputV1[]
}

export const EXTRA_ASSET_MAX_FILES = 8
export const EXTRA_ASSET_MAX_BYTES = 10 * 1024 * 1024
export const EXTRA_ASSET_MAX_TOTAL_BYTES = 40 * 1024 * 1024
export const EXTRA_ASSET_MAX_PIXELS = 16_000_000
export const EXTRA_ASSET_ALLOWED_EXT = ['png', 'jpg', 'jpeg', 'webp'] as const
