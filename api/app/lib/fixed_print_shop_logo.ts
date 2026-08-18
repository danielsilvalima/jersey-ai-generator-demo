import { access, readFile } from 'node:fs/promises'
import app from '@adonisjs/core/services/app'
import { ImageGenerationError } from '#services/art_image_service'

export const FIXED_PRINT_SHOP_LOGO_REL_PATH = 'assets/logos/gad-sport-logo-motor.png'

/**
 * Logo fixa da estamparia (V1) — não depende do upload do usuário.
 * Fonte: assets/logos/LOGO GAD.svg → raster scripts/rasterize_print_shop_logo.mjs
 * Enviada ao motor como logo.jpeg.
 */
export async function loadFixedPrintShopLogo(): Promise<Buffer> {
  const absPath = app.makePath(FIXED_PRINT_SHOP_LOGO_REL_PATH)
  try {
    await access(absPath)
  } catch {
    throw new ImageGenerationError(
      `Logo fixa da estamparia não encontrada em ${FIXED_PRINT_SHOP_LOGO_REL_PATH}.`,
      500,
      'print_shop_logo_missing'
    )
  }

  return readFile(absPath)
}
