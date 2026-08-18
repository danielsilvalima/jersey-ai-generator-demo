import sharp from 'sharp'
import type { BrandPalette } from '#models/art_generation'
import { hasAccentColor } from '#lib/brand_palette'

type Rgb = { r: number; g: number; b: number }

function rgbToHex({ r, g, b }: Rgb): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  return `#${[clamp(r), clamp(g), clamp(b)].map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

function luminance({ r, g, b }: Rgb): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** K-means simples (k=3) em amostra reduzida — §6.4 extração local de paleta. */
function kMeansColors(pixels: Rgb[], k: number): Rgb[] {
  if (pixels.length === 0) return []
  const centroids: Rgb[] = []
  for (let i = 0; i < k; i++) {
    centroids.push({ ...pixels[Math.floor((i * pixels.length) / k)] })
  }

  for (let iter = 0; iter < 8; iter++) {
    const buckets: Rgb[][] = Array.from({ length: k }, () => [])
    for (const p of pixels) {
      let best = 0
      let bestDist = Infinity
      for (let c = 0; c < k; c++) {
        const d =
          (p.r - centroids[c].r) ** 2 + (p.g - centroids[c].g) ** 2 + (p.b - centroids[c].b) ** 2
        if (d < bestDist) {
          bestDist = d
          best = c
        }
      }
      buckets[best].push(p)
    }
    for (let c = 0; c < k; c++) {
      if (buckets[c].length === 0) continue
      centroids[c] = {
        r: buckets[c].reduce((s, p) => s + p.r, 0) / buckets[c].length,
        g: buckets[c].reduce((s, p) => s + p.g, 0) / buckets[c].length,
        b: buckets[c].reduce((s, p) => s + p.b, 0) / buckets[c].length,
      }
    }
  }

  return centroids.sort((a, b) => luminance(b) - luminance(a))
}

/**
 * Extrai até 3 cores dominantes de imagem raster (PNG/JPG).
 * Ignora pixels quase brancos/transparentes.
 */
export async function extractDominantPalette(imageBuffer: Buffer): Promise<Partial<BrandPalette>> {
  const { data, info } = await sharp(imageBuffer)
    .resize(64, 64, { fit: 'inside' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const pixels: Rgb[] = []
  for (let i = 0; i < data.length; i += info.channels) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const a = info.channels >= 4 ? data[i + 3] : 255
    if (a < 40) continue
    if (r > 245 && g > 245 && b > 245) continue
    pixels.push({ r, g, b })
  }

  const clusters = kMeansColors(pixels, 3)
  if (clusters.length === 0) return {}

  const [primary, secondary, accent] = clusters
  return {
    primaria: rgbToHex(primary),
    secundaria: rgbToHex(secondary ?? primary),
    destaque: rgbToHex(accent ?? secondary ?? primary),
  }
}

/** Mescla paleta extraída da logo com a escolhida pelo usuário (usuário prevalece se já definiu). */
export function mergeExtractedPalette(
  userPalette: BrandPalette,
  extracted: Partial<BrandPalette>
): BrandPalette {
  const merged: BrandPalette = {
    primaria: userPalette.primaria || extracted.primaria || '#0033A0',
    secundaria: userPalette.secundaria || extracted.secundaria || '#1A1A1A',
  }

  if (hasAccentColor(userPalette)) {
    merged.destaque = userPalette.destaque!.trim()
  } else if (userPalette.destaque === '') {
    merged.destaque = ''
  } else if (extracted.destaque?.trim()) {
    merged.destaque = extracted.destaque.trim()
  }

  return merged
}
