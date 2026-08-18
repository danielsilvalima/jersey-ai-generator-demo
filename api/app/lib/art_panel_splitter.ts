import { PNG } from 'pngjs'
import {
  FOUR_PANEL_2X2_REGIONS,
  FOUR_PANEL_REGIONS,
  LEGACY_FOUR_PANEL_REGIONS,
  type NormRect,
} from '#lib/four_panel_layout'

export type RgbaBitmap = {
  width: number
  height: number
  data: Buffer | Uint8Array
}

export type JerseyPanelArt = {
  front: RgbaBitmap
  back: RgbaBitmap
  sleeveL: RgbaBitmap
  sleeveR: RgbaBitmap
}

export type SplitJerseyPanelOptions = {
  layout?: 'auto' | 'four_panel' | 'two_panel'
}

function cropRect(art: RgbaBitmap, x0: number, y0: number, w: number, h: number): RgbaBitmap {
  const out = new PNG({ width: w, height: h, colorType: 6, inputColorType: 6, inputHasAlpha: true }) as RgbaBitmap
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = Math.min(art.width - 1, x0 + x)
      const sy = Math.min(art.height - 1, y0 + y)
      const sIdx = (art.width * sy + sx) << 2
      const dIdx = (w * y + x) << 2
      out.data[dIdx] = art.data[sIdx]
      out.data[dIdx + 1] = art.data[sIdx + 1]
      out.data[dIdx + 2] = art.data[sIdx + 2]
      out.data[dIdx + 3] = art.data[sIdx + 3]
    }
  }
  return out
}

function cropNormRect(art: RgbaBitmap, region: NormRect): RgbaBitmap {
  const x0 = Math.round(region.x * art.width)
  const y0 = Math.round(region.y * art.height)
  const w = Math.max(1, Math.round(region.w * art.width))
  const h = Math.max(1, Math.round(region.h * art.height))
  return cropRect(art, x0, y0, w, h)
}

function cropVerticalSlice(art: RgbaBitmap, index: number, total: number): RgbaBitmap {
  const sliceW = Math.floor(art.width / total)
  const x0 = index * sliceW
  const w = index === total - 1 ? art.width - x0 : sliceW
  return cropRect(art, x0, 0, w, art.height)
}

function countOpaqueInRect(art: RgbaBitmap, x0: number, y0: number, w: number, h: number): number {
  let count = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = x0 + x
      const sy = y0 + y
      if (sx >= art.width || sy >= art.height) continue
      const idx = (art.width * sy + sx) << 2
      if (art.data[idx + 3] > 24) count++
    }
  }
  return count
}

function sleeveRegionPixels(
  art: RgbaBitmap,
  regions: Record<'sleeveL' | 'sleeveR', NormRect>,
  side: 'sleeveL' | 'sleeveR'
): number {  const r = regions[side]
  return countOpaqueInRect(
    art,
    Math.round(r.x * art.width),
    Math.round(r.y * art.height),
    Math.round(r.w * art.width),
    Math.round(r.h * art.height)
  )
}

function looksLikeRegionLayout(
  art: RgbaBitmap,
  regions: Record<'front' | 'back' | 'sleeveL' | 'sleeveR', NormRect>
): boolean {
  const ratio = art.width / Math.max(1, art.height)
  if (ratio < 1.2) return false

  const sleeveL = sleeveRegionPixels(art, regions, 'sleeveL')
  const sleeveR = sleeveRegionPixels(art, regions, 'sleeveR')
  const minSleeve = art.width * art.height * 0.008
  return sleeveL > minSleeve && sleeveR > minSleeve
}

/**
 * Folha 2×2 da API: frente|costas em cima, mangas embaixo.
 * Diferencia do GAD (manga estreita à direita + manga centralizada embaixo).
 */
export function looksLike2x2FourPanelSheet(art: RgbaBitmap): boolean {
  const w = art.width
  const h = art.height
  if (w / Math.max(1, h) < 1.2) return false

  const mx = Math.floor(w / 2)
  const my = Math.floor(h / 2)
  const minQ = w * h * 0.035

  const tl = countOpaqueInRect(art, 0, 0, mx, my)
  const tr = countOpaqueInRect(art, mx, 0, w - mx, my)
  const bl = countOpaqueInRect(art, 0, my, mx, h - my)
  const br = countOpaqueInRect(art, mx, my, w - mx, h - my)

  if (tl < minQ || tr < minQ || bl < minQ || br < minQ) return false

  // No GAD a manga inferior fica centralizada — canto inferior-esquerdo costuma ser vazio.
  const gadEmptyBottomLeft = countOpaqueInRect(art, 0, my, Math.floor(mx * 0.7), h - my)
  return gadEmptyBottomLeft >= minQ * 0.25
}

/**
 * Detecta folha técnica 4 painéis (layout GAD ou legado vertical).
 */
export function looksLikeFourPanelJerseyComposition(art: RgbaBitmap): boolean {
  if (looksLike2x2FourPanelSheet(art)) return false

  return (
    looksLikeRegionLayout(art, FOUR_PANEL_REGIONS) ||
    looksLikeRegionLayout(art, LEGACY_FOUR_PANEL_REGIONS)
  )
}

/** Recorte GAD com margem interna — evita gutter preto entre painéis. */
const MOTOR_CROP_INSET = 0.006

function insetNormRect(region: NormRect, inset: number): NormRect {
  return {
    x: region.x + region.w * inset,
    y: region.y + region.h * inset,
    w: region.w * (1 - inset * 2),
    h: region.h * (1 - inset * 2),
  }
}

function splitWithInsetRegions(
  art: RgbaBitmap,
  regions: Record<'front' | 'back' | 'sleeveL' | 'sleeveR', NormRect>
): JerseyPanelArt {
  return {
    front: cropNormRect(art, insetNormRect(regions.front, MOTOR_CROP_INSET)),
    back: cropNormRect(art, insetNormRect(regions.back, MOTOR_CROP_INSET)),
    sleeveL: cropNormRect(art, insetNormRect(regions.sleeveL, MOTOR_CROP_INSET)),
    sleeveR: cropNormRect(art, insetNormRect(regions.sleeveR, MOTOR_CROP_INSET)),
  }
}

/** Recorte grade 2×2 (saída típica OpenAI 1536×1024). */
export function splitFourPanel2x2Sheet(art: RgbaBitmap): JerseyPanelArt {
  return splitWithInsetRegions(art, FOUR_PANEL_2X2_REGIONS)
}

/**
 * Folha do motor OpenAI/Gemini — recorte por gabarito GAD (não por detecção de blobs).
 */
export function splitFourPanelMotorSheet(art: RgbaBitmap): JerseyPanelArt {
  if (
    looksLikeRegionLayout(art, LEGACY_FOUR_PANEL_REGIONS) &&
    !looksLikeRegionLayout(art, FOUR_PANEL_REGIONS)
  ) {
    return splitWithInsetRegions(art, LEGACY_FOUR_PANEL_REGIONS)
  }
  return splitWithInsetRegions(art, FOUR_PANEL_REGIONS)
}

/** Recorte proporcional da folha 4 painéis (layout tech pack). */
export function splitFourPanelJerseyArt(art: RgbaBitmap): JerseyPanelArt {
  return splitFourPanelMotorSheet(art)
}

/**
 * Detecta composição frente+costas já pronta (como no gemini.google.com):
 * paisagem com conteúdo opaco em ambas as metades.
 */
export function looksLikeTwoPanelJerseyComposition(art: RgbaBitmap): boolean {
  const ratio = art.width / Math.max(1, art.height)
  if (ratio < 1.25) return false

  const mid = Math.floor(art.width / 2)
  const left = countOpaqueInRect(art, 0, 0, mid, art.height)
  const right = countOpaqueInRect(art, mid, 0, art.width - mid, art.height)
  const total = left + right
  if (total < art.width * art.height * 0.04) return false

  const leftShare = left / total
  return leftShare > 0.22 && leftShare < 0.78
}

function splitTwoPanelJerseyArt(art: RgbaBitmap): JerseyPanelArt {
  const ratio = art.width / Math.max(1, art.height)

  if (ratio >= 1.2) {
    const front = cropVerticalSlice(art, 0, 2)
    const back = cropVerticalSlice(art, 1, 2)
    const sw = Math.max(1, Math.floor(front.width * 0.22))
    return {
      front,
      back,
      sleeveL: cropRect(front, 0, 0, sw, front.height),
      sleeveR: cropRect(back, back.width - sw, 0, sw, back.height),
    }
  }

  const sw = Math.max(1, Math.floor(art.width * 0.2))
  return {
    front: art,
    back: art,
    sleeveL: cropRect(art, 0, 0, sw, art.height),
    sleeveR: cropRect(art, art.width - sw, 0, sw, art.height),
  }
}

/**
 * Esportivo: 4 painéis (tech pack) ou fallback 2 painéis (frente | costas).
 */
export function splitJerseyPanelArt(
  art: RgbaBitmap,
  options: SplitJerseyPanelOptions = {}
): JerseyPanelArt {
  const layout = options.layout ?? 'auto'

  if (layout === 'four_panel') {
    return splitFourPanelJerseyArt(art)
  }
  if (layout === 'two_panel') {
    return splitTwoPanelJerseyArt(art)
  }

  if (looksLike2x2FourPanelSheet(art)) {
    return splitFourPanel2x2Sheet(art)
  }

  if (looksLikeFourPanelJerseyComposition(art)) {
    return splitFourPanelJerseyArt(art)
  }

  return splitTwoPanelJerseyArt(art)
}
