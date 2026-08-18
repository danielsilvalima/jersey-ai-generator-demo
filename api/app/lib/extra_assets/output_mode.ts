import {
  OUTPUT_MODE_CATALOG_COMPOSITE_TEE_V2,
  OUTPUT_MODE_CATALOG_COMPOSITE_TEE_V3,
  OUTPUT_MODE_CATALOG_COMPOSITE_V2,
  OUTPUT_MODE_CATALOG_COMPOSITE_V3,
} from '#lib/image_motor_types'
import { PIPELINE_VERSION_MOCKUP_ASSETS_V1 } from '#lib/extra_assets/types'

export function isFootballCatalogComposite(mode: string | null | undefined): boolean {
  return mode === OUTPUT_MODE_CATALOG_COMPOSITE_V2 || mode === OUTPUT_MODE_CATALOG_COMPOSITE_V3
}

export function isTeeCatalogComposite(mode: string | null | undefined): boolean {
  return (
    mode === OUTPUT_MODE_CATALOG_COMPOSITE_TEE_V2 || mode === OUTPUT_MODE_CATALOG_COMPOSITE_TEE_V3
  )
}

export function isV2FamilyCatalog(mode: string | null | undefined): boolean {
  return isFootballCatalogComposite(mode) || isTeeCatalogComposite(mode)
}

export function resolveOutputModeWithExtras(input: {
  productType: string
  outputMode: string
  hasExtras: boolean
}): { outputMode: string; pipelineVersion: string | null } {
  if (!input.hasExtras) {
    return { outputMode: input.outputMode, pipelineVersion: null }
  }
  if (input.productType === 'normal_shirt' || input.outputMode === OUTPUT_MODE_CATALOG_COMPOSITE_TEE_V2) {
    return {
      outputMode: OUTPUT_MODE_CATALOG_COMPOSITE_TEE_V3,
      pipelineVersion: PIPELINE_VERSION_MOCKUP_ASSETS_V1,
    }
  }
  if (
    input.outputMode === OUTPUT_MODE_CATALOG_COMPOSITE_V2 ||
    input.outputMode === OUTPUT_MODE_CATALOG_COMPOSITE_V3
  ) {
    return {
      outputMode: OUTPUT_MODE_CATALOG_COMPOSITE_V3,
      pipelineVersion: PIPELINE_VERSION_MOCKUP_ASSETS_V1,
    }
  }
  return { outputMode: input.outputMode, pipelineVersion: PIPELINE_VERSION_MOCKUP_ASSETS_V1 }
}
