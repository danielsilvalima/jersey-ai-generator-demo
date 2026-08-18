import {
  drawTtfLargeNumberInRect,
  drawTtfTextOnBitmap,
  fitFontSize,
  measureTtfText,
} from '#lib/ttf_text_renderer'
import type { ClientBrief } from '#lib/prompt_builder'
import { resolveAccentColor, resolveBodyPanelBackground, resolveBodyPanelInkColor } from '#lib/brand_palette'
import { backTypographyRenderOptions, backTypographySafeRect, resolveBackTypographyStyle } from '#lib/jersey_typography_style'
import {
  extractPlayerName,
  extractPlayerNumber,
  extractQuotedPhrase,
  resolveClubNameForOverlay,
} from '#lib/prompt_builder'
import type { BrandPalette } from '#models/art_generation'
import { FRONT_TEAM_NAME } from '#lib/team_name_placement'

export type PanelRect = { x: number; y: number; w: number; h: number }

type RgbaBitmap = {
  width: number
  height: number
  data: Buffer | Uint8Array
}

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

function fillRect(canvas: RgbaBitmap, rect: PanelRect, color: Rgb) {
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      setPixel(canvas, x, y, color)
    }
  }
}

function drawDiagonalSash(canvas: RgbaBitmap, rect: PanelRect, sashColor: Rgb) {
  const stripW = Math.max(40, Math.floor(rect.w * 0.3))
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    const localY = y - rect.y
    const centerX =
      rect.x +
      Math.floor(rect.w * 0.62) -
      Math.floor((localY / Math.max(1, rect.h)) * rect.w * 0.45)
    for (let dx = -Math.floor(stripW / 2); dx <= Math.floor(stripW / 2); dx++) {
      setPixel(canvas, centerX + dx, y, sashColor)
    }
  }
}

function drawGeometricCrest(canvas: RgbaBitmap, rect: PanelRect, accent: Rgb, body: Rgb) {
  const cx = rect.x + Math.floor(rect.w * 0.2)
  const cy = rect.y + Math.floor(rect.h * 0.26)
  const radius = Math.floor(Math.min(rect.w, rect.h) * 0.1)

  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) {
      if (x * x + y * y <= radius * radius) {
        setPixel(canvas, cx + x, cy + y, accent)
      }
    }
  }

  for (let y = -Math.floor(radius * 0.3); y <= Math.floor(radius * 0.3); y++) {
    for (let x = -Math.floor(radius * 0.4); x <= Math.floor(radius * 0.4); x++) {
      setPixel(canvas, cx + x, cy + y + Math.floor(radius * 0.05), body)
    }
  }
}

/** Mangas: azul sólido + faixa dourada discreta no punho (sem hachura diagonal). */
export function drawSleevePattern(canvas: RgbaBitmap, rect: PanelRect, palette: BrandPalette) {
  const accent = hexToRgb(resolveAccentColor(palette))
  const body = hexToRgb(palette.primaria)
  fillRect(canvas, rect, body)

  const cuffH = Math.max(12, Math.floor(rect.h * 0.12))
  const cuffY = rect.y + rect.h - cuffH
  for (let y = cuffY; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      setPixel(canvas, x, y, accent)
    }
  }

  const stripeH = Math.max(4, Math.floor(rect.h * 0.025))
  const stripeY = rect.y + Math.floor(rect.h * 0.35)
  for (let y = stripeY; y < stripeY + stripeH; y++) {
    for (let x = rect.x + 4; x < rect.x + rect.w - 4; x++) {
      setPixel(canvas, x, y, hexToRgb(palette.secundaria))
    }
  }
}

export function drawBackShoulderStripes(canvas: RgbaBitmap, rect: PanelRect, palette: BrandPalette) {
  const subtle = hexToRgb(palette.secundaria)
  const stripeH = Math.max(3, Math.floor(rect.h * 0.018))
  for (const yRatio of [0.07, 0.11]) {
    const y = rect.y + Math.floor(rect.h * yRatio)
    for (let dy = 0; dy < stripeH; dy++) {
      for (let x = rect.x + 8; x < rect.x + rect.w - 8; x++) {
        setPixel(canvas, x, y + dy, subtle, 180)
      }
    }
  }
}

function clubNameLines(club: string): string[] {
  const normalized = club.trim().toUpperCase()
  const parts = normalized.split(/\s+/).filter(Boolean)
  if (parts.length === 0) return ['']
  // Multi-word club names: one word per line (classic football stacking).
  if (parts.length >= 2) return parts
  if (normalized.length <= 14) return [normalized]
  const half = Math.ceil(normalized.length / 2)
  return [normalized.slice(0, half), normalized.slice(half)]
}

/** Nome do time na frente — grande, horizontal, altura do diafragma. */
export function drawFrontTeamNameLarge(
  canvas: RgbaBitmap,
  rect: PanelRect,
  club: string,
  palette: BrandPalette,
  options?: { stroke?: boolean }
) {
  if (!club.trim()) return

  const lines = clubNameLines(club)
  const textColor = hexToRgb(resolveBodyPanelInkColor(palette))
  const strokeColor = hexToRgb(resolveBodyPanelBackground(palette))
  const maxW = rect.w * FRONT_TEAM_NAME.maxWidthRatio
  const lineH = Math.max(28, Math.floor(rect.h * FRONT_TEAM_NAME.maxHeightRatio))
  const centerX = rect.x + rect.w / 2
  const blockH = lines.length * lineH + (lines.length - 1) * Math.floor(lineH * 0.15)
  let y = rect.y + Math.floor(rect.h * FRONT_TEAM_NAME.centerYRatio) - Math.floor(blockH / 2)
  const strokePx = options?.stroke ? Math.max(6, Math.floor(lineH * 0.08)) : 0

  lines.forEach((line) => {
    const fontSize = fitFontSize(line, maxW, lineH, 'BowlbyOneSC')
    const baselineY = y + fontSize * 0.85
    drawTtfTextOnBitmap(canvas, line, centerX, baselineY, fontSize, textColor, 'BowlbyOneSC', 'center', {
      scaleX: 1.06,
      boldPx: 2,
      baseline: 'alphabetic',
      strokePx,
      strokeColor: strokePx > 0 ? strokeColor : undefined,
    })
    y += lineH + Math.floor(lineH * 0.15)
  })
}

/** Nome do clube sobre o peito — sem faixa horizontal que cobre o design. */
function drawClubNameBanner(
  canvas: RgbaBitmap,
  rect: PanelRect,
  club: string,
  palette: BrandPalette
) {
  if (!club.trim()) return

  const lines = clubNameLines(club)
  const textColor = hexToRgb(resolveBodyPanelInkColor(palette))
  const inset = Math.max(8, Math.floor(rect.w * 0.04))
  const maxW = (rect.w - inset * 2) * 0.92
  const lineH = Math.max(22, Math.floor(rect.h * 0.07))
  const startY = rect.y + Math.floor(rect.h * 0.5)

  lines.forEach((line, i) => {
    const fontSize = fitFontSize(line, maxW, lineH, 'BebasNeue')
    const centerX = rect.x + rect.w / 2
    const y = startY + i * (lineH + 4) + fontSize * 0.85
    drawTtfTextOnBitmap(canvas, line, centerX, y, fontSize, textColor, 'BebasNeue', 'center')
  })
}

/** Frase do prompt (aspas) — tipografia local legível. */
function drawPhraseOnPanel(
  canvas: RgbaBitmap,
  rect: PanelRect,
  phrase: string,
  palette: BrandPalette
) {
  const gold = hexToRgb(resolveAccentColor(palette))
  const white = hexToRgb(palette.secundaria)
  const maxW = rect.w * 0.88
  const fontSize = fitFontSize(phrase, maxW, rect.h * 0.14, 'BebasNeue')
  const centerX = rect.x + rect.w / 2
  const baseY = rect.y + Math.floor(rect.h * 0.62)
  drawTtfTextOnBitmap(canvas, phrase.toUpperCase(), centerX + 2, baseY + 2, fontSize, { r: 30, g: 30, b: 30 }, 'BebasNeue', 'center')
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

export function needsBackTypographyOverlay(prompt: string, brief?: ClientBrief): boolean {
  return Boolean(
    brief?.clubName?.trim() || brief?.playerName?.trim() || extractPlayerNumber(prompt, brief)
  )
}

export function wantsDiagonalSash(prompt: string): boolean {
  return /faixa|diagonal|sash|listra|stripe|banda/i.test(prompt)
}

export function wantsGeometricCrest(prompt: string): boolean {
  return /escudo|le[aã]o|crest|shield|lion|emblema|badge/i.test(prompt)
}

export function overlayFrontBranding(
  canvas: RgbaBitmap,
  rect: PanelRect,
  palette: BrandPalette,
  prompt: string,
  brief?: ClientBrief,
  options?: { skipBaseFill?: boolean; includeTypography?: boolean; includeGraphics?: boolean }
) {
  if (!options?.skipBaseFill) {
    fillRect(canvas, rect, hexToRgb(palette.primaria))
  }

  const drawGraphics = options?.includeGraphics !== false
  if (drawGraphics) {
    if (wantsDiagonalSash(prompt)) {
      drawDiagonalSash(canvas, rect, hexToRgb(palette.secundaria))
    }
    if (wantsGeometricCrest(prompt)) {
      drawGeometricCrest(canvas, rect, hexToRgb(resolveAccentColor(palette)), hexToRgb(palette.primaria))
    }
  }

  if (options?.includeTypography !== false) {
    const club = resolveClubNameForOverlay(prompt, brief)
    if (club) drawClubNameBanner(canvas, rect, club, palette)

    const phrase = extractQuotedPhrase(prompt)
    if (phrase) {
      drawPhraseOnPanel(canvas, rect, phrase, palette)
    }
  }
}

function drawBackTeamNameAboveNumber(
  canvas: RgbaBitmap,
  rect: PanelRect,
  club: string,
  palette: BrandPalette,
  style?: string
) {
  const typo = resolveBackTypographyStyle(style)
  const render = backTypographyRenderOptions(typo)
  const lines = clubNameLines(club)
  const textColor = hexToRgb(resolveBodyPanelInkColor(palette))
  const maxW = rect.w * 0.92
  const lineH = Math.max(20, Math.floor(rect.h * typo.teamHeightRatio))
  const centerX = rect.x + rect.w / 2
  const anchorY = rect.y + Math.floor(rect.h * typo.teamNameYRatio)

  lines.forEach((line, index) => {
    const fontSize = fitFontSize(line, maxW, lineH, typo.teamFont, render)
    const gap = Math.max(4, Math.floor(lineH * 0.35))
    const lineY = anchorY + index * (lineH + gap)
    drawTtfTextOnBitmap(canvas, line, centerX, lineY, fontSize, textColor, typo.teamFont, 'center', {
      ...render,
      baseline: 'middle',
    })
  })
}

function drawBackPlayerNameBelowNumber(
  canvas: RgbaBitmap,
  rect: PanelRect,
  name: string,
  palette: BrandPalette,
  style?: string
) {
  const typo = resolveBackTypographyStyle(style)
  const render = backTypographyRenderOptions(typo)
  const normalized = name.trim().toUpperCase()
  if (!normalized) return

  const textColor = hexToRgb(resolveBodyPanelInkColor(palette))
  const maxW = rect.w * 0.92
  const maxH = Math.max(20, Math.floor(rect.h * typo.nameHeightRatio))
  const fontSize = fitFontSize(normalized, maxW, maxH, typo.nameFont, render)
  const centerX = rect.x + rect.w / 2
  const centerY = rect.y + Math.floor(rect.h * typo.nameYRatio)
  drawTtfTextOnBitmap(canvas, normalized, centerX, centerY, fontSize, textColor, typo.nameFont, 'center', {
    ...render,
    baseline: 'middle',
  })
}

export function overlayBackBranding(
  canvas: RgbaBitmap,
  rect: PanelRect,
  palette: BrandPalette,
  prompt: string,
  brief?: ClientBrief,
  options?: {
    skipBaseFill?: boolean
    includeTypography?: boolean
    includeGraphics?: boolean
    style?: string
    /** When false, skip team/club name on back (front-only placement). Default true. */
    includeTeamName?: boolean
  }
) {
  if (!options?.skipBaseFill) {
    fillRect(canvas, rect, hexToRgb(resolveBodyPanelBackground(palette)))
  }

  if (options?.includeGraphics !== false) {
    drawBackShoulderStripes(canvas, rect, palette)
  }

  if (options?.includeTypography !== false) {
    const typo = resolveBackTypographyStyle(options?.style)
    const render = backTypographyRenderOptions(typo)
    const typoRect = backTypographySafeRect(rect)
    const club = brief?.clubName?.trim()
    if (club && options?.includeTeamName !== false) {
      drawBackTeamNameAboveNumber(canvas, typoRect, club, palette, options?.style)
    }

    const number = extractPlayerNumber(prompt, brief)
    if (number) {
      drawTtfLargeNumberInRect(canvas, typoRect, number, hexToRgb(resolveBodyPanelInkColor(palette)), {
        font: typo.numberFont,
        maxWidthRatio: typo.numberMaxWidthRatio,
        maxHeightRatio: typo.numberMaxHeightRatio,
        yRatio: typo.numberYRatio,
        scaleX: render.scaleX,
        boldPx: render.boldPx,
      })
    }

    const playerName = extractPlayerName(prompt, brief)
    if (playerName) {
      drawBackPlayerNameBelowNumber(canvas, typoRect, playerName, palette, options?.style)
    }
  }

  if (options?.includeGraphics !== false && wantsCaptainArmband(prompt)) {
    drawCaptainArmband(canvas, rect, palette)
  }
}

export function wantsCaptainArmband(prompt: string): boolean {
  return /capit[aã]o|captain|braçadeira/i.test(prompt)
}

export function drawCaptainArmband(canvas: RgbaBitmap, rect: PanelRect, palette: BrandPalette) {
  const gold = hexToRgb(resolveAccentColor(palette))
  const bandW = Math.max(10, Math.floor(rect.w * 0.32))
  const bandH = Math.max(8, Math.floor(rect.h * 0.055))
  const x = rect.x + Math.floor(rect.w * 0.06)
  const y = rect.y + Math.floor(rect.h * 0.58)

  for (let dy = 0; dy < bandH; dy++) {
    for (let dx = 0; dx < bandW; dx++) {
      setPixel(canvas, x + dx, y + dy, gold)
    }
  }

  const fontSize = fitFontSize('C', bandW * 0.6, bandH * 1.4, 'BebasNeue')
  const tw = measureTtfText('C', fontSize, 'BebasNeue')
  drawTtfTextOnBitmap(
    canvas,
    'C',
    x + (bandW - tw) / 2,
    y + bandH - 2,
    fontSize,
    hexToRgb(palette.primaria),
    'BebasNeue'
  )
}
