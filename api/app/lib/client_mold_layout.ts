export type NormRect = { x: number; y: number; w: number; h: number }

/** Escala preview: 60 cm → 720 px (12 px/cm). */
export const MOLD_PX_PER_CM = 12

/** Medidas físicas do molde de sublimação (referência do cliente). */
export const CLIENT_MOLD_CM = {
  front: { w: 60, h: 78 },
  back: { w: 60, h: 78 },
  sleeve: { w: 53, h: 24 },
} as const

/** Largura total do molde de referência (cm): frente + costas + manga superior. */
const REF_TOTAL_W_CM = CLIENT_MOLD_CM.front.w + CLIENT_MOLD_CM.back.w + CLIENT_MOLD_CM.sleeve.w
/** Altura total (cm): linha do torso + manga inferior. */
const REF_TOTAL_H_CM = CLIENT_MOLD_CM.back.h + CLIENT_MOLD_CM.sleeve.h

/**
 * Regiões normalizadas no arquivo de referência do cliente (layout GAD).
 * Topo: frente | costas | manga. Base: segunda manga centralizada sob frente+costas.
 */
export const CLIENT_MOLD_REF_REGIONS: Record<'front' | 'back' | 'sleeveL' | 'sleeveR', NormRect> = {
  front: {
    x: 0,
    y: 0,
    w: CLIENT_MOLD_CM.front.w / REF_TOTAL_W_CM,
    h: CLIENT_MOLD_CM.front.h / REF_TOTAL_H_CM,
  },
  back: {
    x: CLIENT_MOLD_CM.front.w / REF_TOTAL_W_CM,
    y: 0,
    w: CLIENT_MOLD_CM.back.w / REF_TOTAL_W_CM,
    h: CLIENT_MOLD_CM.back.h / REF_TOTAL_H_CM,
  },
  sleeveL: {
    x: (CLIENT_MOLD_CM.front.w + CLIENT_MOLD_CM.back.w) / REF_TOTAL_W_CM,
    y: 0,
    w: CLIENT_MOLD_CM.sleeve.w / REF_TOTAL_W_CM,
    h: CLIENT_MOLD_CM.sleeve.h / REF_TOTAL_H_CM,
  },
  sleeveR: {
    x:
      (CLIENT_MOLD_CM.front.w + CLIENT_MOLD_CM.back.w - CLIENT_MOLD_CM.sleeve.w) /
      2 /
      REF_TOTAL_W_CM,
    y: CLIENT_MOLD_CM.back.h / REF_TOTAL_H_CM,
    w: CLIENT_MOLD_CM.sleeve.w / REF_TOTAL_W_CM,
    h: CLIENT_MOLD_CM.sleeve.h / REF_TOTAL_H_CM,
  },
}

export type RgbaBitmap = {
  width: number
  height: number
  data: Buffer | Uint8Array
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

function regionOpaque(art: RgbaBitmap, region: NormRect): number {
  return countOpaqueInRect(
    art,
    Math.round(region.x * art.width),
    Math.round(region.y * art.height),
    Math.round(region.w * art.width),
    Math.round(region.h * art.height)
  )
}

/**
 * Detecta folha de molde do cliente (frente+costas+manga topo + manga base).
 */
export function looksLikeClientMoldReference(art: RgbaBitmap): boolean {
  const ratio = art.width / Math.max(1, art.height)
  if (ratio < 1.42 || ratio > 2.2) return false

  const minPatch = art.width * art.height * 0.008
  const topRight = regionOpaque(art, CLIENT_MOLD_REF_REGIONS.sleeveL)
  const bottom = regionOpaque(art, CLIENT_MOLD_REF_REGIONS.sleeveR)
  const front = regionOpaque(art, CLIENT_MOLD_REF_REGIONS.front)
  const back = regionOpaque(art, CLIENT_MOLD_REF_REGIONS.back)

  if (topRight < minPatch || bottom < minPatch || front < minPatch || back < minPatch) {
    return false
  }

  // Mangas horizontais ocupam faixa mais baixa que o torso.
  const topRightH = CLIENT_MOLD_REF_REGIONS.sleeveL.h
  const frontH = CLIENT_MOLD_REF_REGIONS.front.h
  return topRightH < frontH * 0.55
}
