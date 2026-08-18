import sharp from 'sharp'
import { bitmapFromPngBuffer, bitmapToPngBuffer, hexToRgb, type RgbaBitmap, type Rgb } from '#lib/rgba_bitmap'

const DEFAULT_NEAR_THRESHOLD = 26
const LIGHT_PRIMARY_LUMA_MIN = 200

function parseSharpBackground(hex: string): { r: number; g: number; b: number; alpha: number } {
  const c = hexToRgb(hex)
  return { r: c.r, g: c.g, b: c.b, alpha: 1 }
}

export function isNearRgb(
  r: number,
  g: number,
  b: number,
  target: Rgb,
  threshold = DEFAULT_NEAR_THRESHOLD
): boolean {
  return (
    Math.abs(r - target.r) <= threshold &&
    Math.abs(g - target.g) <= threshold &&
    Math.abs(b - target.b) <= threshold
  )
}

function isNearWhite(r: number, g: number, b: number, threshold = 238): boolean {
  return r >= threshold && g >= threshold && b >= threshold
}

function isBackgroundLikePixel(
  r: number,
  g: number,
  b: number,
  primary: Rgb,
  threshold = DEFAULT_NEAR_THRESHOLD
): boolean {
  if (isNearRgb(r, g, b, primary, threshold)) return true
  const luma = 0.299 * primary.r + 0.587 * primary.g + 0.114 * primary.b
  if (luma >= LIGHT_PRIMARY_LUMA_MIN && isNearWhite(r, g, b, 235)) return true
  return false
}

/**
 * Remove fundo conectado às bordas (cor primária ou branco em painéis claros).
 * Preserva branco interno ao motivo quando desconectado das bordas.
 */
export function knockOutEdgeConnectedBackground(
  png: Buffer,
  backgroundHex: string,
  threshold = DEFAULT_NEAR_THRESHOLD
): Buffer {
  const bitmap = bitmapFromPngBuffer(png)
  const { width, height, data } = bitmap
  const primary = hexToRgb(backgroundHex)
  const visited = new Uint8Array(width * height)
  const queue: number[] = []

  const tryEnqueue = (x: number, y: number) => {
    const idx = y * width + x
    if (visited[idx]) return
    const p = idx << 2
    const a = data[p + 3]
    if (a < 20) {
      visited[idx] = 1
      queue.push(idx)
      return
    }
    if (!isBackgroundLikePixel(data[p], data[p + 1], data[p + 2], primary, threshold)) return
    visited[idx] = 1
    queue.push(idx)
  }

  for (let x = 0; x < width; x++) {
    tryEnqueue(x, 0)
    tryEnqueue(x, height - 1)
  }
  for (let y = 0; y < height; y++) {
    tryEnqueue(0, y)
    tryEnqueue(width - 1, y)
  }

  while (queue.length > 0) {
    const idx = queue.pop()!
    const x = idx % width
    const y = Math.floor(idx / width)
    const p = idx << 2
    data[p + 3] = 0

    if (x > 0) tryEnqueue(x - 1, y)
    if (x < width - 1) tryEnqueue(x + 1, y)
    if (y > 0) tryEnqueue(x, y - 1)
    if (y < height - 1) tryEnqueue(x, y + 1)
  }

  return bitmapToPngBuffer(bitmap)
}

/**
 * Prepara camada de referência para motor ou composição local:
 * flatten na primária, trim, remove fundo das bordas (alpha).
 */
export async function prepareReferenceArtLayer(
  referencePng: Buffer,
  backgroundHex: string,
  secondaryHex?: string
): Promise<Buffer> {
  const bg = parseSharpBackground(backgroundHex)
  let pipeline = sharp(referencePng).flatten({ background: bg })

  try {
    pipeline = pipeline.trim({ threshold: 20, background: bg })
  } catch {
    // Sem borda uniforme para trim.
  }

  const trimmed = await pipeline.png().toBuffer()
  return transparentizeReferenceArtBackground(trimmed, backgroundHex, secondaryHex)
}

function isDarkGutterPixel(r: number, g: number, b: number): boolean {
  const luma = 0.299 * r + 0.587 * g + 0.114 * b
  return luma < 48
}

function isInkPixel(r: number, g: number, b: number, primary: Rgb, secondary?: Rgb | null): boolean {
  if (secondary && isNearRgb(r, g, b, secondary, 58)) return true
  if (!isBackgroundLikePixel(r, g, b, primary, 22)) return true
  return false
}

/**
 * Remove fundo da referência no recorte da arte — preserva pixels perto da tinta (gráfico azul).
 */
export function transparentizeReferenceArtBackground(
  png: Buffer,
  backgroundHex: string,
  secondaryHex?: string
): Buffer {
  let bitmap = bitmapFromPngBuffer(knockOutEdgeConnectedBackground(png, backgroundHex, 34))
  const primary = hexToRgb(backgroundHex)
  const secondary = secondaryHex?.trim() ? hexToRgb(secondaryHex.trim()) : null
  const { width, height, data } = bitmap

  const ink = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (width * y + x) << 2
      if (data[p + 3] < 20) continue
      if (isInkPixel(data[p], data[p + 1], data[p + 2], primary, secondary)) {
        ink[y * width + x] = 1
      }
    }
  }

  const nearInk = new Uint8Array(width * height)
  const radius = 3
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!ink[y * width + x]) continue
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
          nearInk[ny * width + nx] = 1
        }
      }
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x
      const p = idx << 2
      if (data[p + 3] < 20) continue
      if (nearInk[idx]) continue
      if (isBackgroundLikePixel(data[p], data[p + 1], data[p + 2], primary, 34)) {
        data[p + 3] = 0
      }
    }
  }

  return bitmapToPngBuffer(bitmap)
}

/**
 * Remove faixa preta/cinza das bordas do painel (gutter da folha IA ao recortar).
 */
export function stripPanelEdgeGutter(
  panel: RgbaBitmap,
  primaryHex: string,
  edgePx = 6
): RgbaBitmap {
  const primary = hexToRgb(primaryHex)
  const { width, height, data } = panel
  const band = Math.max(2, Math.min(edgePx, Math.floor(Math.min(width, height) * 0.02)))

  const paint = (x: number, y: number) => {
    const p = (width * y + x) << 2
    data[p] = primary.r
    data[p + 1] = primary.g
    data[p + 2] = primary.b
    data[p + 3] = 255
  }

  for (let y = 0; y < band; y++) {
    for (let x = 0; x < width; x++) {
      const p = (width * y + x) << 2
      if (data[p + 3] < 20 || isDarkGutterPixel(data[p], data[p + 1], data[p + 2])) {
        paint(x, y)
      }
    }
  }

  for (let y = height - band; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (width * y + x) << 2
      if (data[p + 3] < 20 || isDarkGutterPixel(data[p], data[p + 1], data[p + 2])) {
        paint(x, y)
      }
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < band; x++) {
      const p = (width * y + x) << 2
      if (data[p + 3] < 20 || isDarkGutterPixel(data[p], data[p + 1], data[p + 2])) {
        paint(x, y)
      }
    }
    for (let x = width - band; x < width; x++) {
      const p = (width * y + x) << 2
      if (data[p + 3] < 20 || isDarkGutterPixel(data[p], data[p + 1], data[p + 2])) {
        paint(x, y)
      }
    }
  }

  return panel
}

/**
 * Uniformiza fundo do painel gerado pela IA — remove caixa off-white da referência.
 */
export function harmonizePanelBackgroundToPrimary(
  panel: RgbaBitmap,
  primaryHex: string,
  threshold = DEFAULT_NEAR_THRESHOLD
): RgbaBitmap {
  const primary = hexToRgb(primaryHex)
  const { width, height, data } = panel
  const visited = new Uint8Array(width * height)
  const queue: number[] = []

  const tryEnqueue = (x: number, y: number) => {
    const idx = y * width + x
    if (visited[idx]) return
    const p = idx << 2
    const a = data[p + 3]
    if (a < 20) {
      visited[idx] = 1
      queue.push(idx)
      return
    }
    if (isDarkGutterPixel(data[p], data[p + 1], data[p + 2])) {
      visited[idx] = 1
      queue.push(idx)
      return
    }
    if (!isBackgroundLikePixel(data[p], data[p + 1], data[p + 2], primary, threshold)) return
    visited[idx] = 1
    queue.push(idx)
  }

  for (let x = 0; x < width; x++) {
    tryEnqueue(x, 0)
    tryEnqueue(x, height - 1)
  }
  for (let y = 0; y < height; y++) {
    tryEnqueue(0, y)
    tryEnqueue(width - 1, y)
  }

  while (queue.length > 0) {
    const idx = queue.pop()!
    const p = idx << 2
    data[p] = primary.r
    data[p + 1] = primary.g
    data[p + 2] = primary.b
    data[p + 3] = 255

    const x = idx % width
    const y = Math.floor(idx / width)
    if (x > 0) tryEnqueue(x - 1, y)
    if (x < width - 1) tryEnqueue(x + 1, y)
    if (y > 0) tryEnqueue(x, y - 1)
    if (y < height - 1) tryEnqueue(x, y + 1)
  }

  return panel
}
