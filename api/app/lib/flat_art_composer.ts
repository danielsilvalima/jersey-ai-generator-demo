import { PNG } from 'pngjs'
import type { ClientBrief } from '#lib/prompt_builder'
import type { MoldPanelsConfig } from '#lib/mold_template'
import { extractQuotedPhrase, isSportsJerseyBrief } from '#lib/prompt_builder'
import {
  drawSleevePattern,
  overlayBackBranding,
  overlayFrontBranding,
  wantsDiagonalSash,
  wantsGeometricCrest,
} from '#lib/jersey_panel_decorator'
import { drawTtfTextOnBitmap, fitFontSize } from '#lib/ttf_text_renderer'
import type { BrandPalette } from '#models/art_generation'
import { resolveAccentColor } from '#lib/brand_palette'

export const FLAT_ART_WIDTH = 1600
export const FLAT_ART_HEIGHT = 800
export const CHEST_PRINT_SIZE = 1200

type RgbaBitmap = {
  width: number
  height: number
  data: Buffer | Uint8Array
}

type PanelRect = { x: number; y: number; w: number; h: number }

type Rgb = { r: number; g: number; b: number }

function hexToRgb(hex: string): Rgb {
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

function setPixel(canvas: RgbaBitmap, x: number, y: number, color: Rgb, a = 255) {
  if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return
  const idx = (canvas.width * y + x) << 2
  canvas.data[idx] = color.r
  canvas.data[idx + 1] = color.g
  canvas.data[idx + 2] = color.b
  canvas.data[idx + 3] = a
}

function fillRect(canvas: RgbaBitmap, x0: number, y0: number, x1: number, y1: number, color: Rgb) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      setPixel(canvas, x, y, color)
    }
  }
}

function panelRect(panelIndex: 0 | 1): PanelRect {
  const w = Math.floor(FLAT_ART_WIDTH / 2)
  return { x: panelIndex * w, y: 0, w, h: FLAT_ART_HEIGHT }
}

function drawAngularDiagonalSash(canvas: RgbaBitmap, rect: PanelRect, color: Rgb) {
  const stripW = Math.max(48, Math.floor(rect.w * 0.22))
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    const localY = y - rect.y
    const t = localY / Math.max(1, rect.h)
    const centerX = rect.x + Math.floor(rect.w * (0.72 - t * 0.55))
    for (let dx = -Math.floor(stripW / 2); dx <= Math.floor(stripW / 2); dx++) {
      setPixel(canvas, centerX + dx, y, color)
    }
  }
}

function drawGeometricLionCrest(canvas: RgbaBitmap, rect: PanelRect, accent: Rgb, body: Rgb) {
  const cx = rect.x + Math.floor(rect.w * 0.5)
  const cy = rect.y + Math.floor(rect.h * 0.28)
  const radius = Math.floor(Math.min(rect.w, rect.h) * 0.12)

  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) {
      if (x * x + y * y <= radius * radius) {
        setPixel(canvas, cx + x, cy + y, accent)
      }
    }
  }

  const maneR = Math.floor(radius * 0.85)
  for (let y = -maneR; y <= Math.floor(maneR * 0.15); y++) {
    for (let x = -maneR; x <= maneR; x++) {
      if (x * x + y * y <= maneR * maneR) {
        setPixel(canvas, cx + x, cy + y - Math.floor(radius * 0.12), body)
      }
    }
  }
}

function wantsCrownOfThorns(prompt: string): boolean {
  return /coroa de espinho|coroa|espinho|thorn|crown/i.test(prompt)
}

function drawCrownOfThorns(canvas: RgbaBitmap, rect: PanelRect, color: Rgb) {
  const cx = rect.x + Math.floor(rect.w / 2)
  const cy = rect.y + Math.floor(rect.h * 0.14)
  const radius = Math.floor(Math.min(rect.w, rect.h) * 0.09)
  const spikes = 14

  for (let i = 0; i < spikes; i++) {
    const angle = (i / spikes) * Math.PI * 2
    const x1 = cx + Math.cos(angle) * radius
    const y1 = cy + Math.sin(angle) * radius
    const x2 = cx + Math.cos(angle) * (radius + 18)
    const y2 = cy + Math.sin(angle) * (radius + 18)
    for (let t = 0; t <= 1; t += 0.05) {
      const x = Math.round(x1 + (x2 - x1) * t)
      const y = Math.round(y1 + (y2 - y1) * t)
      setPixel(canvas, x, y, color)
      setPixel(canvas, x + 1, y, color)
    }
  }

  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) {
      if (x * x + y * y <= radius * radius) {
        setPixel(canvas, cx + x, cy + y, color, 220)
      }
    }
  }
}

function drawGrungePhrase(canvas: RgbaBitmap, rect: PanelRect, phrase: string, gold: Rgb, white: Rgb) {
  const maxW = rect.w * 0.88
  const fontSize = fitFontSize(phrase, maxW, rect.h * 0.16, 'BebasNeue')
  const centerX = rect.x + rect.w / 2
  const baseY = rect.y + Math.floor(rect.h * 0.58)

  const offsets = [
    { dx: 3, dy: 2, color: { r: 40, g: 40, b: 40 } },
    { dx: -2, dy: 3, color: { r: 60, g: 50, b: 30 } },
  ]
  for (const o of offsets) {
    drawTtfTextOnBitmap(
      canvas,
      phrase.toUpperCase(),
      centerX + o.dx,
      baseY + o.dy,
      fontSize,
      o.color,
      'BebasNeue',
      'center'
    )
  }
  drawTtfTextOnBitmap(canvas, phrase.toUpperCase(), centerX, baseY, fontSize, gold, 'BebasNeue', 'center')
  drawTtfTextOnBitmap(
    canvas,
    phrase.toUpperCase(),
    centerX - 1,
    baseY - 1,
    Math.max(10, fontSize - 2),
    white,
    'BebasNeue',
    'center'
  )
}

function drawUrbanAccentLines(canvas: RgbaBitmap, rect: PanelRect, accent: Rgb) {
  const count = 5
  for (let i = 0; i < count; i++) {
    const x0 = rect.x + Math.floor((rect.w * (i + 1)) / (count + 1))
    const h = Math.floor(rect.h * (0.08 + (i % 3) * 0.04))
    const y0 = rect.y + rect.h - h - Math.floor(rect.h * 0.06)
    for (let y = y0; y < y0 + h; y++) {
      for (let dx = 0; dx < 3; dx++) {
        setPixel(canvas, x0 + dx, y, accent, 200)
      }
    }
  }
}

function drawBackPanelGraphics(canvas: RgbaBitmap, rect: PanelRect, palette: BrandPalette) {
  const body = hexToRgb(palette.primaria)
  const subtle = hexToRgb(palette.secundaria)
  fillRect(canvas, rect.x, rect.y, rect.x + rect.w - 1, rect.y + rect.h - 1, body)

  const stripeH = Math.max(4, Math.floor(rect.h * 0.02))
  for (const yRatio of [0.06, 0.1]) {
    const y = rect.y + Math.floor(rect.h * yRatio)
    for (let dy = 0; dy < stripeH; dy++) {
      for (let x = rect.x + 12; x < rect.x + rect.w - 12; x++) {
        setPixel(canvas, x, y + dy, subtle, 190)
      }
    }
  }
}

function wantsUrbanAccent(prompt: string): boolean {
  return /urbano|urban|premium|grafite|graffiti|street|contempor|grunge/i.test(prompt)
}

function paintFrontGraphics(canvas: RgbaBitmap, rect: PanelRect, palette: BrandPalette, prompt: string) {
  fillRect(canvas, rect.x, rect.y, rect.x + rect.w - 1, rect.y + rect.h - 1, hexToRgb(palette.primaria))

  if (wantsCrownOfThorns(prompt)) {
    drawCrownOfThorns(canvas, rect, hexToRgb(resolveAccentColor(palette)))
  }
  if (wantsGeometricCrest(prompt) || /le[aã]o|lion/i.test(prompt)) {
    drawGeometricLionCrest(canvas, rect, hexToRgb(resolveAccentColor(palette)), hexToRgb(palette.primaria))
  }
  if (wantsDiagonalSash(prompt)) {
    drawAngularDiagonalSash(canvas, rect, hexToRgb(palette.secundaria))
  }
  if (wantsUrbanAccent(prompt)) {
    drawUrbanAccentLines(canvas, rect, hexToRgb(resolveAccentColor(palette)))
  }

  const phrase = extractQuotedPhrase(prompt)
  if (phrase) {
    drawGrungePhrase(canvas, rect, phrase, hexToRgb(resolveAccentColor(palette)), hexToRgb(palette.secundaria))
  }
}

export type FlatArtComposeOptions = {
  graphicsOnly?: boolean
  moldPanels?: MoldPanelsConfig
}

export function composeTwoPanelTextureFromPrompt(
  prompt: string,
  palette: BrandPalette,
  brief?: ClientBrief,
  moldPanels?: MoldPanelsConfig
): Buffer {
  return composeTwoPanelFlatArt(prompt, palette, brief, { graphicsOnly: true, moldPanels })
}

/** Tipografia do prompt sobre textura existente (mesma base da matriz). */
export function applyTypographyToTwoPanelPng(
  pngBuffer: Buffer,
  prompt: string,
  palette: BrandPalette,
  brief?: ClientBrief
): Buffer {
  const canvas = PNG.sync.read(pngBuffer) as RgbaBitmap
  const front = panelRect(0)
  const back = panelRect(1)

  overlayFrontBranding(canvas, front, palette, prompt, brief, {
    skipBaseFill: true,
    includeGraphics: false,
    includeTypography: true,
  })
  overlayBackBranding(canvas, back, palette, prompt, brief, {
    skipBaseFill: true,
    includeGraphics: false,
    includeTypography: true,
  })

  return PNG.sync.write(canvas as PNG)
}

export function composeTwoPanelFlatArt(
  prompt: string,
  palette: BrandPalette,
  brief?: ClientBrief,
  options: FlatArtComposeOptions = {}
): Buffer {
  const canvas = new PNG({
    width: FLAT_ART_WIDTH,
    height: FLAT_ART_HEIGHT,
    colorType: 6,
    inputColorType: 6,
    inputHasAlpha: true,
  }) as RgbaBitmap

  for (let i = 0; i < canvas.data.length; i += 4) {
    canvas.data[i + 3] = 0
  }

  const front = panelRect(0)
  const back = panelRect(1)

  paintFrontGraphics(canvas, front, palette, prompt)
  drawBackPanelGraphics(canvas, back, palette)

  if (!options.graphicsOnly && isSportsJerseyBrief(prompt, brief, options.moldPanels)) {
    overlayFrontBranding(canvas, front, palette, prompt, brief, {
      skipBaseFill: true,
      includeGraphics: false,
      includeTypography: true,
    })
    overlayBackBranding(canvas, back, palette, prompt, brief, {
      skipBaseFill: true,
      includeGraphics: false,
      includeTypography: true,
    })
  }

  return PNG.sync.write(canvas as PNG)
}

/** Estampa isolada no peito (cristã, streetwear, frase). */
export function composeChestPrintFlatArt(prompt: string, palette: BrandPalette): Buffer {
  const size = CHEST_PRINT_SIZE
  const canvas = new PNG({
    width: size,
    height: size,
    colorType: 6,
    inputColorType: 6,
    inputHasAlpha: true,
  }) as RgbaBitmap

  for (let i = 0; i < canvas.data.length; i += 4) {
    canvas.data[i + 3] = 0
  }

  const rect: PanelRect = {
    x: Math.floor(size * 0.12),
    y: Math.floor(size * 0.1),
    w: Math.floor(size * 0.76),
    h: Math.floor(size * 0.8),
  }

  paintFrontGraphics(canvas, rect, palette, prompt)
  return PNG.sync.write(canvas as PNG)
}

/** Painéis 2D vazios (só cor base) — matriz/mockup compõem tipografia do prompt. */
export function composeBlankTwoPanelArt(palette: BrandPalette): Buffer {
  const canvas = new PNG({
    width: FLAT_ART_WIDTH,
    height: FLAT_ART_HEIGHT,
    colorType: 6,
    inputColorType: 6,
    inputHasAlpha: true,
  }) as RgbaBitmap

  for (let i = 0; i < canvas.data.length; i += 4) {
    canvas.data[i + 3] = 0
  }

  const body = hexToRgb(palette.primaria)
  const front = panelRect(0)
  const back = panelRect(1)
  fillRect(canvas, front.x, front.y, front.x + front.w - 1, front.y + front.h - 1, body)
  fillRect(canvas, back.x, back.y, back.x + back.w - 1, back.y + back.h - 1, body)
  return PNG.sync.write(canvas as PNG)
}

export function composeBlankChestPrintArt(palette: BrandPalette): Buffer {
  const size = CHEST_PRINT_SIZE
  const canvas = new PNG({
    width: size,
    height: size,
    colorType: 6,
    inputColorType: 6,
    inputHasAlpha: true,
  }) as RgbaBitmap
  for (let i = 0; i < canvas.data.length; i += 4) {
    canvas.data[i + 3] = 0
  }
  const body = hexToRgb(palette.primaria)
  const pad = Math.floor(size * 0.12)
  fillRect(canvas, pad, pad, size - pad - 1, size - pad - 1, body)
  return PNG.sync.write(canvas as PNG)
}

export function composeBlankFlatArt(palette: BrandPalette, sportsJersey: boolean): Buffer {
  return sportsJersey ? composeBlankTwoPanelArt(palette) : composeBlankChestPrintArt(palette)
}

export function composeLocalFlatArt(
  prompt: string,
  palette: BrandPalette,
  brief?: ClientBrief,
  options: FlatArtComposeOptions = {}
): Buffer {
  if (isSportsJerseyBrief(prompt, brief, options.moldPanels)) {
    return composeTwoPanelFlatArt(prompt, palette, brief, options)
  }
  return composeChestPrintFlatArt(prompt, palette)
}

export function composeSleeveSliceArt(palette: BrandPalette): Buffer {
  const w = 400
  const h = 880
  const canvas = new PNG({ width: w, height: h, colorType: 6, inputColorType: 6, inputHasAlpha: true }) as RgbaBitmap
  for (let i = 0; i < canvas.data.length; i += 4) {
    canvas.data[i + 3] = 255
  }
  drawSleevePattern(canvas, { x: 0, y: 0, w, h }, palette)
  return PNG.sync.write(canvas as unknown as PNG)
}
