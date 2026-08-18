import sharp from 'sharp'
import {
  looksLikeFourPanelJerseyComposition,
  looksLikeTwoPanelJerseyComposition,
} from '#lib/art_panel_splitter'
import { looksLikeClientMoldReference } from '#lib/client_mold_layout'
import { bitmapFromPngBuffer, hexToRgb, type RgbaBitmap } from '#lib/rgba_bitmap'

/**
 * Referência típica do cliente: logo/arte única (quadrada ou retrato),
 * não folha técnica nem mockup frente|costas.
 */
export function looksLikeLogoReference(art: RgbaBitmap): boolean {
  if (looksLikeClientMoldReference(art)) return false
  if (looksLikeFourPanelJerseyComposition(art)) return false
  if (looksLikeTwoPanelJerseyComposition(art)) return false

  const ratio = art.width / Math.max(1, art.height)
  return ratio >= 0.45 && ratio <= 1.55
}

/** @deprecated use gad_kit_composer — mantido para compatibilidade */
export async function prepareLogoPanel(
  referencePng: Buffer,
  width: number,
  height: number,
  bgHex: string,
  paddingRatio = 0.06
): Promise<RgbaBitmap> {
  const bg = hexToRgb(bgHex)
  let trimmed = referencePng

  try {
    trimmed = await sharp(referencePng)
      .flatten({ background: bgHex })
      .trim({ threshold: 18, background: bg })
      .png()
      .toBuffer()
  } catch {
    trimmed = await sharp(referencePng).flatten({ background: bgHex }).png().toBuffer()
  }

  const pad = paddingRatio
  const innerW = Math.max(1, Math.floor(width * (1 - pad * 2)))
  const innerH = Math.max(1, Math.floor(height * (1 - pad * 2)))

  const logo = await sharp(trimmed)
    .resize(innerW, innerH, { fit: 'inside' })
    .png()
    .toBuffer()

  const output = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: bg.r, g: bg.g, b: bg.b, alpha: 1 },
    },
  })
    .composite([{ input: logo, gravity: 'center' }])
    .png()
    .toBuffer()

  return bitmapFromPngBuffer(output)
}
