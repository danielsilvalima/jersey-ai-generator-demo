import sharp from 'sharp'
import { PNG } from 'pngjs'
import type { BrandPalette } from '#models/art_generation'
import { FLAT_ART_WIDTH, FLAT_ART_HEIGHT } from '#lib/flat_art_composer'

export type ElementPositions = {
  frente?: boolean
  costas?: boolean
  manga?: boolean
  shorts?: boolean
}

export type StoredReference = {
  filename: string
  relativePath: string
  mime: string
}

type RgbaBitmap = {
  width: number
  height: number
  data: Buffer | Uint8Array
}

function panelRect(panelIndex: 0 | 1) {
  const w = Math.floor(FLAT_ART_WIDTH / 2)
  return { x: panelIndex * w, y: 0, w, h: FLAT_ART_HEIGHT }
}

function blitWithAlpha(
  canvas: RgbaBitmap,
  overlay: RgbaBitmap,
  destX: number,
  destY: number,
  destW: number,
  destH: number
) {
  for (let y = 0; y < destH; y++) {
    for (let x = 0; x < destW; x++) {
      const sx = Math.floor((x / Math.max(1, destW - 1)) * (overlay.width - 1))
      const sy = Math.floor((y / Math.max(1, destH - 1)) * (overlay.height - 1))
      const sIdx = (overlay.width * sy + sx) << 2
      const alpha = overlay.data[sIdx + 3] / 255
      if (alpha <= 0.02) continue
      const dx = destX + x
      const dy = destY + y
      if (dx < 0 || dy < 0 || dx >= canvas.width || dy >= canvas.height) continue
      const dIdx = (canvas.width * dy + dx) << 2
      const inv = 1 - alpha
      canvas.data[dIdx] = Math.round(overlay.data[sIdx] * alpha + canvas.data[dIdx] * inv)
      canvas.data[dIdx + 1] = Math.round(overlay.data[sIdx + 1] * alpha + canvas.data[dIdx + 1] * inv)
      canvas.data[dIdx + 2] = Math.round(overlay.data[sIdx + 2] * alpha + canvas.data[dIdx + 2] * inv)
      canvas.data[dIdx + 3] = 255
    }
  }
}

export async function rasterizeReferenceFile(buffer: Buffer, filename: string): Promise<Buffer | null> {
  const ext = (filename.split('.').pop() ?? '').toLowerCase()
  try {
    const inputOptions =
      ext === 'svg' ? { density: 200 } : ext === 'pdf' ? { density: 200, page: 0 } : undefined
    const pipeline = sharp(buffer, inputOptions)
      .resize(1200, 1200, { fit: 'inside', withoutEnlargement: false })
      .ensureAlpha()
      .png()
    return await pipeline.toBuffer()
  } catch {
    return null
  }
}

export async function applyReferencesToTwoPanelPng(
  basePng: Buffer,
  referencePngs: Buffer[],
  positions: ElementPositions
): Promise<Buffer> {
  if (referencePngs.length === 0) return basePng

  const canvas = PNG.sync.read(basePng) as RgbaBitmap
  const front = panelRect(0)
  const back = panelRect(1)

  const placeOnPanel = (panel: typeof front, png: Buffer, scale = 0.55) => {
    const overlay = PNG.sync.read(png) as RgbaBitmap
    const maxW = Math.floor(panel.w * scale)
    const maxH = Math.floor(panel.h * scale)
    const aspect = overlay.width / Math.max(1, overlay.height)
    let destW = maxW
    let destH = Math.floor(destW / aspect)
    if (destH > maxH) {
      destH = maxH
      destW = Math.floor(destH * aspect)
    }
    const destX = panel.x + Math.floor((panel.w - destW) / 2)
    const destY = panel.y + Math.floor((panel.h - destH) * 0.38)
    blitWithAlpha(canvas, overlay, destX, destY, destW, destH)
  }

  referencePngs.forEach((png, index) => {
    const onFront = positions.frente !== false && (index === 0 || positions.frente)
    const onBack = positions.costas !== false && index > 0 && positions.costas
    if (onFront) placeOnPanel(front, png)
    if (onBack) placeOnPanel(back, png, 0.5)

    if (positions.manga !== false) {
      const overlay = PNG.sync.read(png) as RgbaBitmap
      const sw = Math.max(32, Math.floor(front.w * 0.18))
      const sh = Math.floor(front.h * 0.35)
      if (onFront || index === 0) {
        blitWithAlpha(
          canvas,
          overlay,
          front.x + 8,
          front.y + Math.floor(front.h * 0.32),
          sw,
          sh
        )
        blitWithAlpha(
          canvas,
          overlay,
          back.x + back.w - sw - 8,
          back.y + Math.floor(back.h * 0.32),
          sw,
          sh
        )
      }
    }

    if (positions.shorts !== false && index === 0) {
      const overlay = PNG.sync.read(png) as RgbaBitmap
      const bandH = Math.max(24, Math.floor(front.h * 0.12))
      blitWithAlpha(canvas, overlay, front.x + 24, front.y + front.h - bandH - 8, front.w - 48, bandH)
      blitWithAlpha(canvas, overlay, back.x + 24, back.y + back.h - bandH - 8, back.w - 48, bandH)
    }
  })

  return PNG.sync.write(canvas as PNG)
}

/** Overlay da referência no centro da arte de estampa no peito. */
export async function applyReferenceToChestPrintPng(
  chestPng: Buffer,
  referencePng: Buffer
): Promise<Buffer> {
  const canvas = PNG.sync.read(chestPng) as RgbaBitmap
  const overlay = PNG.sync.read(referencePng) as RgbaBitmap
  const scale = 0.55
  const maxW = Math.floor(canvas.width * scale)
  const maxH = Math.floor(canvas.height * scale)
  const aspect = overlay.width / Math.max(1, overlay.height)
  let destW = maxW
  let destH = Math.floor(destW / aspect)
  if (destH > maxH) {
    destH = maxH
    destW = Math.floor(destH * aspect)
  }
  const destX = Math.floor((canvas.width - destW) / 2)
  const destY = Math.floor((canvas.height - destH) * 0.38)
  blitWithAlpha(canvas, overlay, destX, destY, destW, destH)
  return PNG.sync.write(canvas as PNG)
}

/** Textura base a partir da primeira referência raster (Ramo B — arte pronta). */
export async function composeTwoPanelFromReference(
  referencePng: Buffer,
  palette: BrandPalette
): Promise<Buffer> {
  const canvas = new PNG({
    width: FLAT_ART_WIDTH,
    height: FLAT_ART_HEIGHT,
    colorType: 6,
    inputColorType: 6,
    inputHasAlpha: true,
  }) as RgbaBitmap

  const body = palette.primaria.replace('#', '')
  const pr = Number.parseInt(body.slice(0, 2), 16)
  const pg = Number.parseInt(body.slice(2, 4), 16)
  const pb = Number.parseInt(body.slice(4, 6), 16)
  for (let i = 0; i < canvas.data.length; i += 4) {
    canvas.data[i] = pr
    canvas.data[i + 1] = pg
    canvas.data[i + 2] = pb
    canvas.data[i + 3] = 255
  }

  const front = panelRect(0)
  const back = panelRect(1)
  const overlay = PNG.sync.read(referencePng) as RgbaBitmap
  blitWithAlpha(canvas, overlay, front.x + 24, front.y + 24, front.w - 48, front.h - 48)
  blitWithAlpha(canvas, overlay, back.x + 24, back.y + 24, back.w - 48, back.h - 48)

  return PNG.sync.write(canvas as PNG)
}
