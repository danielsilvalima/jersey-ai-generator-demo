/**
 * Client crest stamp prep — preserve interior whites (castle, lettering, ball).
 */
import sharp from 'sharp'
import { bitmapFromPngBuffer, bitmapToPngBuffer } from '#lib/rgba_bitmap'

/** Edge flood: only near-pure white outside the crest outline. */
export function knockOutExteriorWhiteOnly(png: Buffer, whiteMin = 250): Buffer {
  const bitmap = bitmapFromPngBuffer(png)
  const { width, height, data } = bitmap
  const visited = new Uint8Array(width * height)
  const queue: number[] = []

  const isExteriorWhite = (r: number, g: number, b: number, a: number) => {
    if (a < 20) return true
    return r >= whiteMin && g >= whiteMin && b >= whiteMin
  }

  const tryEnqueue = (x: number, y: number) => {
    const idx = y * width + x
    if (visited[idx]) return
    const p = idx << 2
    if (!isExteriorWhite(data[p], data[p + 1], data[p + 2], data[p + 3])) return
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

export async function prepareCrestStamp(crestPng: Buffer): Promise<Buffer> {
  let trimmed: Buffer
  try {
    trimmed = await sharp(crestPng).ensureAlpha().trim({ threshold: 12 }).png().toBuffer()
  } catch {
    trimmed = await sharp(crestPng).ensureAlpha().png().toBuffer()
  }
  return knockOutExteriorWhiteOnly(trimmed, 250)
}
