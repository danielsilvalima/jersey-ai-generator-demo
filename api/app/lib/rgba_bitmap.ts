import { PNG } from 'pngjs'

export type RgbaBitmap = {
  width: number
  height: number
  data: Buffer | Uint8Array
}

export type Rect = { x: number; y: number; w: number; h: number }

export type Rgb = { r: number; g: number; b: number }

export function hexToRgb(hex: string): Rgb {
  const h = hex.replace('#', '')
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h
  const n = Number.parseInt(full, 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

export function createBitmap(width: number, height: number, fill?: Rgb): RgbaBitmap {
  const bitmap = new PNG({
    width,
    height,
    colorType: 6,
    inputColorType: 6,
    inputHasAlpha: true,
  }) as RgbaBitmap
  if (fill) {
    fillRect(bitmap, { x: 0, y: 0, w: width, h: height }, fill)
  }
  return bitmap
}

export function setPixel(
  canvas: RgbaBitmap,
  x: number,
  y: number,
  color: Rgb,
  a = 255
): void {
  if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return
  const idx = (canvas.width * y + x) << 2
  canvas.data[idx] = color.r
  canvas.data[idx + 1] = color.g
  canvas.data[idx + 2] = color.b
  canvas.data[idx + 3] = a
}

export function fillRect(canvas: RgbaBitmap, rect: Rect, color: Rgb, alpha = 255): void {
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      if (alpha >= 255) {
        setPixel(canvas, x, y, color, 255)
      } else {
        const inv = 1 - alpha / 255
        const idx = (canvas.width * y + x) << 2
        if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) continue
        canvas.data[idx] = Math.round(color.r * (alpha / 255) + canvas.data[idx] * inv)
        canvas.data[idx + 1] = Math.round(color.g * (alpha / 255) + canvas.data[idx + 1] * inv)
        canvas.data[idx + 2] = Math.round(color.b * (alpha / 255) + canvas.data[idx + 2] * inv)
        canvas.data[idx + 3] = 255
      }
    }
  }
}

export function innerRect(panel: Rect, pad: number): Rect {
  return {
    x: panel.x + pad,
    y: panel.y + pad,
    w: panel.w - pad * 2,
    h: panel.h - pad * 2,
  }
}

export function blitScaledWithAlpha(
  dest: RgbaBitmap,
  src: RgbaBitmap,
  destRect: Rect
): void {
  const { x: destX, y: destY, w: destW, h: destH } = destRect
  for (let dy = 0; dy < destH; dy++) {
    for (let dx = 0; dx < destW; dx++) {
      const sx = Math.min(src.width - 1, Math.floor((dx / Math.max(1, destW)) * src.width))
      const sy = Math.min(src.height - 1, Math.floor((dy / Math.max(1, destH)) * src.height))
      const sIdx = (src.width * sy + sx) << 2
      const x = destX + dx
      const y = destY + dy
      if (x < 0 || y < 0 || x >= dest.width || y >= dest.height) continue
      const alpha = src.data[sIdx + 3] / 255
      if (alpha <= 0.02) continue
      const dIdx = (dest.width * y + x) << 2
      const inv = 1 - alpha
      dest.data[dIdx] = Math.round(src.data[sIdx] * alpha + dest.data[dIdx] * inv)
      dest.data[dIdx + 1] = Math.round(src.data[sIdx + 1] * alpha + dest.data[dIdx + 1] * inv)
      dest.data[dIdx + 2] = Math.round(src.data[sIdx + 2] * alpha + dest.data[dIdx + 2] * inv)
      dest.data[dIdx + 3] = 255
    }
  }
}

/** Média RGB das bordas — útil para preencher margem sem criar faixa de outra cor. */
export function sampleEdgeAverageColor(bitmap: RgbaBitmap): Rgb | null {
  const w = bitmap.width
  const h = bitmap.height
  if (w < 2 || h < 2) return null

  let r = 0
  let g = 0
  let b = 0
  let count = 0

  const sample = (x: number, y: number) => {
    const idx = (w * y + x) << 2
    if (bitmap.data[idx + 3] < 128) return
    r += bitmap.data[idx]
    g += bitmap.data[idx + 1]
    b += bitmap.data[idx + 2]
    count++
  }

  for (let x = 0; x < w; x++) {
    sample(x, 0)
    sample(x, h - 1)
  }
  for (let y = 1; y < h - 1; y++) {
    sample(0, y)
    sample(w - 1, y)
  }

  if (count === 0) return null
  return {
    r: Math.round(r / count),
    g: Math.round(g / count),
    b: Math.round(b / count),
  }
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  return `#${[clamp(r), clamp(g), clamp(b)].map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

export function bitmapFromPngBuffer(buffer: Buffer): RgbaBitmap {
  return PNG.sync.read(buffer) as RgbaBitmap
}

export function bitmapToPngBuffer(bitmap: RgbaBitmap): Buffer {
  return PNG.sync.write(bitmap as PNG)
}

export function cmToPx(cm: number, dpi: number): number {
  return Math.round((cm / 2.54) * dpi)
}
