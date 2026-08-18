/** Opções extras ao gerar a partir de referência (+ logo da estamparia). */
export type ImageMotorReferenceOptions = {
  printShopLogoPng?: Buffer
}

export type PresentationMockupImages = {
  mockupBasePng: Buffer
  designReferencePng: Buffer
  printShopLogoPng: Buffer
}

/** V1: mockup 3D + referência + logo + gabarito fixo (ordem canônica do prompt). */
export type CatalogCompositeImages = {
  mockupBasePng: Buffer
  designReferencePng: Buffer
  printShopLogoPng: Buffer
  gabaritoPng: Buffer
}

/** V2: mockup 3D + logo + referência + fundo GAD por gola (fundo só no 3D). */
export type CatalogCompositeV2Images = {
  mockupBasePng: Buffer
  designReferencePng: Buffer
  printShopLogoPng: Buffer
  mockupBackgroundPng: Buffer
}

export type MockupAssetEditImages = {
  mockup3dPng: Buffer
  placementGuidePng: Buffer
  assetAtlasPng: Buffer
}

export const OUTPUT_MODE_CATALOG_COMPOSITE_V1 = 'catalog_composite_v1' as const
export const OUTPUT_MODE_CATALOG_COMPOSITE_V2 = 'catalog_composite_v2' as const
/** Camisa normal (t-shirt) — paralelo ao V2 de futebol; não altera o fluxo soccer. */
export const OUTPUT_MODE_CATALOG_COMPOSITE_TEE_V2 = 'catalog_composite_tee_v2' as const
export const OUTPUT_MODE_CATALOG_COMPOSITE_V3 = 'catalog_composite_v3' as const
export const OUTPUT_MODE_CATALOG_COMPOSITE_TEE_V3 = 'catalog_composite_tee_v3' as const
export type OutputMode =
  | typeof OUTPUT_MODE_CATALOG_COMPOSITE_V1
  | typeof OUTPUT_MODE_CATALOG_COMPOSITE_V2
  | typeof OUTPUT_MODE_CATALOG_COMPOSITE_TEE_V2
  | typeof OUTPUT_MODE_CATALOG_COMPOSITE_V3
  | typeof OUTPUT_MODE_CATALOG_COMPOSITE_TEE_V3
  | 'legacy'

export const PRODUCT_TYPE_FOOTBALL_KIT = 'football_kit' as const
export const PRODUCT_TYPE_NORMAL_SHIRT = 'normal_shirt' as const
export type ProductType =
  | typeof PRODUCT_TYPE_FOOTBALL_KIT
  | typeof PRODUCT_TYPE_NORMAL_SHIRT
