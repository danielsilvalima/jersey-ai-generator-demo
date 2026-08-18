import { accessSync, statSync } from 'node:fs'
import app from '@adonisjs/core/services/app'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { drawBitmapText, measureBitmapText } from '#lib/bitmap_font'

type RgbaBitmap = {
  width: number
  height: number
  data: Buffer | Uint8Array
}

type Rgb = { r: number; g: number; b: number }

export type TtfTextRenderOptions = {
  /** Horizontal stretch (1 = normal). */
  scaleX?: number
  /** Synthetic bold — extra horizontal draws in px. */
  boldPx?: number
  /** Canvas text baseline (default alphabetic). */
  baseline?: 'alphabetic' | 'middle' | 'top' | 'bottom' | 'hanging' | 'ideographic'
  /** Outline width in px (drawn under fill). */
  strokePx?: number
  strokeColor?: Rgb
}

export type JerseyFont = 'BebasNeue' | 'OswaldBold' | 'BowlbyOneSC'

let fontsReady = false
let bebasAvailable = false
let oswaldAvailable = false
let bowlbyAvailable = false

function ensureFonts(): void {
  if (fontsReady) return

  const fontsDir = app.makePath('assets/fonts')
  bebasAvailable = registerFontIfExists(`${fontsDir}/BebasNeue-Regular.ttf`, 'BebasNeue')
  oswaldAvailable = registerFontIfExists(`${fontsDir}/Oswald-Bold.ttf`, 'OswaldBold')
  bowlbyAvailable = registerFontIfExists(`${fontsDir}/BowlbyOneSC-Regular.ttf`, 'BowlbyOneSC')

  fontsReady = true
}

function registerFontIfExists(path: string, family: string): boolean {
  try {
    accessSync(path)
    const stat = statSync(path)
    if (stat.size < 1000) return false
    GlobalFonts.registerFromPath(path, family)
    return true
  } catch {
    return false
  }
}

export function jerseyFontsReady(): boolean {
  ensureFonts()
  return bebasAvailable || oswaldAvailable || bowlbyAvailable
}

/** Required for football jersey back numbers (PROJECT.md). */
export function isBowlbyNumberFontReady(): boolean {
  ensureFonts()
  return bowlbyAvailable
}

function resolveFamily(font: JerseyFont): string {
  if (font === 'BowlbyOneSC' && bowlbyAvailable) return 'BowlbyOneSC'
  if (font === 'OswaldBold' && oswaldAvailable) return 'OswaldBold'
  if (bebasAvailable) return 'BebasNeue'
  if (oswaldAvailable) return 'OswaldBold'
  if (bowlbyAvailable) return 'BowlbyOneSC'
  return 'BebasNeue'
}

function useBitmapFallback(font: JerseyFont): boolean {
  ensureFonts()
  if (font === 'BowlbyOneSC') return !bowlbyAvailable
  if (font === 'OswaldBold') return !oswaldAvailable
  return !bebasAvailable
}

export function measureTtfText(
  text: string,
  fontSize: number,
  font: JerseyFont,
  renderOptions?: Pick<TtfTextRenderOptions, 'scaleX'>
): number {
  const scaleX = renderOptions?.scaleX ?? 1
  if (useBitmapFallback(font)) {
    const scale = Math.max(2, Math.floor(fontSize / 7))
    return measureBitmapText(text, scale) * scaleX
  }
  ensureFonts()
  const family = resolveFamily(font)
  const probe = createCanvas(4, 4)
  const ctx = probe.getContext('2d')
  ctx.font = `${fontSize}px "${family}"`
  return ctx.measureText(text).width * scaleX
}

export function fitFontSize(
  text: string,
  maxWidth: number,
  maxHeight: number,
  font: JerseyFont,
  renderOptions?: Pick<TtfTextRenderOptions, 'scaleX'>
): number {
  const scaleX = renderOptions?.scaleX ?? 1
  const widthBudget = maxWidth / Math.max(1, scaleX)
  if (useBitmapFallback(font)) {
    let scale = Math.floor(maxHeight / 7)
    while (scale > 2) {
      if (measureBitmapText(text, scale) <= widthBudget && scale * 7 <= maxHeight) {
        return scale * 7
      }
      scale -= 1
    }
    return 14
  }
  ensureFonts()
  let size = Math.floor(maxHeight)
  while (size > 10) {
    const w = measureTtfText(text, size, font, { scaleX })
    if (w <= maxWidth && size <= maxHeight) return size
    size -= 2
  }
  return 10
}

/** Height-first sizing for dominant jersey numbers — fills vertical budget, then shrinks if too wide. */
export function fitJerseyNumberFontSize(
  text: string,
  maxWidth: number,
  targetHeight: number,
  font: JerseyFont,
  renderOptions?: Pick<TtfTextRenderOptions, 'scaleX'>
): number {
  const scaleX = renderOptions?.scaleX ?? 1
  const widthBudget = maxWidth / Math.max(1, scaleX)
  if (useBitmapFallback(font)) {
    let scale = Math.floor(targetHeight / 7)
    while (scale > 2) {
      if (measureBitmapText(text, scale) <= widthBudget) {
        return scale * 7
      }
      scale -= 1
    }
    return 14
  }
  ensureFonts()
  let size = Math.floor(targetHeight)
  while (size > 10) {
    const w = measureTtfText(text, size, font, { scaleX })
    if (w <= maxWidth) return size
    size -= 2
  }
  return 10
}

function drawBitmapTextAligned(
  bitmap: RgbaBitmap,
  text: string,
  x: number,
  y: number,
  fontSize: number,
  color: Rgb,
  align: 'left' | 'center' | 'right',
  renderOptions?: TtfTextRenderOptions
): void {
  const scaleX = renderOptions?.scaleX ?? 1
  const boldPx = renderOptions?.boldPx ?? 0
  const scale = Math.max(2, Math.floor(fontSize / 7))
  const textW = measureBitmapText(text, scale) * scaleX
  const textH = scale * 7
  let drawX = x
  if (align === 'center') drawX = x - textW / 2
  if (align === 'right') drawX = x - textW
  const offsets = boldPx > 0 ? [-boldPx, 0, boldPx] : [0]
  for (const dx of offsets) {
    drawBitmapText(bitmap, text, Math.round(drawX + dx), Math.round(y - textH * 0.85), scale, color)
  }
}

export function drawTtfTextOnBitmap(
  bitmap: RgbaBitmap,
  text: string,
  x: number,
  y: number,
  fontSize: number,
  color: Rgb,
  font: JerseyFont,
  align: 'left' | 'center' | 'right' = 'left',
  renderOptions?: TtfTextRenderOptions
): void {
  if (useBitmapFallback(font)) {
    drawBitmapTextAligned(bitmap, text, x, y, fontSize, color, align, renderOptions)
    return
  }

  ensureFonts()
  const family = resolveFamily(font)
  const scaleX = renderOptions?.scaleX ?? 1
  const boldPx = renderOptions?.boldPx ?? 0
  const strokePx = Math.max(0, renderOptions?.strokePx ?? 0)
  const strokeColor = renderOptions?.strokeColor
  const baseline = renderOptions?.baseline ?? 'alphabetic'

  // Measure on a tiny canvas — never allocate full panel (breaks @ 300 DPI).
  const measureCanvas = createCanvas(8, 8)
  const mctx = measureCanvas.getContext('2d')
  mctx.font = `${fontSize}px "${family}"`
  const metrics = mctx.measureText(text)
  const textW = Math.ceil(Math.abs(metrics.width) * scaleX)
  const asc = Math.ceil(metrics.actualBoundingBoxAscent || fontSize * 0.85)
  const desc = Math.ceil(metrics.actualBoundingBoxDescent || fontSize * 0.25)
  const pad = Math.max(4, boldPx + strokePx + 2)
  const boxW = Math.max(1, textW + pad * 2)
  const boxH = Math.max(1, asc + desc + pad * 2)

  const canvas = createCanvas(boxW, boxH)
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, boxW, boxH)
  ctx.font = `${fontSize}px "${family}"`
  ctx.textAlign = 'left'
  ctx.textBaseline = baseline

  const localX = pad
  const localY = pad + (baseline === 'middle' ? (asc + desc) / 2 : asc)

  ctx.save()
  ctx.translate(localX, localY)
  ctx.scale(scaleX, 1)
  const boldOffsets = boldPx > 0 ? [-boldPx, 0, boldPx] : [0]

  if (strokePx > 0 && strokeColor) {
    ctx.lineWidth = strokePx * 2
    ctx.strokeStyle = `rgb(${strokeColor.r}, ${strokeColor.g}, ${strokeColor.b})`
    ctx.lineJoin = 'round'
    for (const dx of boldOffsets) {
      ctx.strokeText(text, dx, 0)
    }
  }

  ctx.fillStyle = `rgb(${color.r}, ${color.g}, ${color.b})`
  for (const dx of boldOffsets) {
    ctx.fillText(text, dx, 0)
  }
  ctx.restore()

  let destX = Math.round(x - pad)
  if (align === 'center') destX = Math.round(x - textW / 2 - pad)
  if (align === 'right') destX = Math.round(x - textW - pad)
  const destY = Math.round(y - localY)

  const src = ctx.getImageData(0, 0, boxW, boxH).data
  for (let sy = 0; sy < boxH; sy++) {
    const by = destY + sy
    if (by < 0 || by >= bitmap.height) continue
    for (let sx = 0; sx < boxW; sx++) {
      const bx = destX + sx
      if (bx < 0 || bx >= bitmap.width) continue
      const si = (sy * boxW + sx) << 2
      const a = src[si + 3]
      if (a < 8) continue
      const di = (by * bitmap.width + bx) << 2
      const inv = 1 - a / 255
      bitmap.data[di] = Math.round(src[si] * (a / 255) + bitmap.data[di] * inv)
      bitmap.data[di + 1] = Math.round(src[si + 1] * (a / 255) + bitmap.data[di + 1] * inv)
      bitmap.data[di + 2] = Math.round(src[si + 2] * (a / 255) + bitmap.data[di + 2] * inv)
      bitmap.data[di + 3] = Math.min(255, bitmap.data[di + 3] + a)
    }
  }
}

export function drawTtfTextCenteredInRect(
  bitmap: RgbaBitmap,
  rect: { x: number; y: number; w: number; h: number },
  text: string,
  color: Rgb,
  font: JerseyFont,
  yRatio: number,
  maxWidthRatio = 0.88,
  maxHeightRatio = 0.2
): void {
  const maxW = rect.w * maxWidthRatio
  const maxH = rect.h * maxHeightRatio
  const fontSize = fitFontSize(text, maxW, maxH, font)
  const centerX = rect.x + rect.w / 2
  const y = rect.y + rect.h * yRatio + fontSize * 0.5

  drawTtfTextOnBitmap(bitmap, text, centerX, y, fontSize, color, font, 'center')
}

export function drawTtfLargeNumberInRect(
  bitmap: RgbaBitmap,
  rect: { x: number; y: number; w: number; h: number },
  number: string,
  color: Rgb,
  options?: {
    font?: JerseyFont
    maxWidthRatio?: number
    maxHeightRatio?: number
    yRatio?: number
    scaleX?: number
    boldPx?: number
  }
): void {
  const font =
    options?.font ?? (bowlbyAvailable ? 'BowlbyOneSC' : oswaldAvailable ? 'OswaldBold' : 'BebasNeue')
  const renderOptions: TtfTextRenderOptions = {
    scaleX: options?.scaleX,
    boldPx: options?.boldPx,
  }
  const maxW = rect.w * (options?.maxWidthRatio ?? 0.84)
  const maxH = rect.h * (options?.maxHeightRatio ?? 0.68)
  const fontSize = fitJerseyNumberFontSize(number, maxW, maxH, font, renderOptions)
  const centerX = rect.x + rect.w / 2
  const yCenter = options?.yRatio ?? 0.52
  const centerY = rect.y + rect.h * yCenter

  drawTtfTextOnBitmap(bitmap, number, centerX, centerY, fontSize, color, font, 'center', {
    ...renderOptions,
    baseline: 'middle',
  })
}
