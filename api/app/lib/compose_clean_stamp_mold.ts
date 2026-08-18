/**
 * Hybrid mold composition (expected production result):
 * 1) Front/sleeves: AI pattern as full-bleed base
 * 2) Front stamps: GAD @ wearer-right chest + client crest @ wearer-left chest (intact)
 * 3) Back: AI typography preserved when available + GAD above team; else local TTF
 *
 * Gabarito GAD + gen 121/122 expectation.
 */
import sharp from 'sharp'
import { PRINT_DPI, resolveEnabledPanels, type MoldPanelKey } from '#lib/mold_template'
import type { BrandPalette } from '#models/art_generation'
import { resolveBodyPanelBackground } from '#lib/brand_palette'
import {
  bitmapFromPngBuffer,
  bitmapToPngBuffer,
  blitScaledWithAlpha,
  cmToPx,
  createBitmap,
  hexToRgb,
  type Rect,
  type RgbaBitmap,
} from '#lib/rgba_bitmap'
import type { MatrizComposeOptions, MatrizComposeResult } from '#lib/matriz_composer'
import { CLIENT_MOLD_CM } from '#lib/client_mold_layout'
import { drawFrontTeamNameLarge, overlayBackBranding } from '#lib/jersey_panel_decorator'
import type { ClientBrief } from '#lib/prompt_builder'
import {
  applyPrintShopLogoToPanelPng,
  preparePrintShopLogoBitmap,
  PRINT_SHOP_LOGO_BACK_MAX_WIDTH_RATIO,
} from '#lib/print_shop_logo_composer'
import {
  normalizeTeamNamePlacement,
  teamNameOnBack,
  teamNameOnFront,
  type TeamNamePlacement,
} from '#lib/team_name_placement'
import { GAD_BACK_WITH_LOGO_EXTRA_SHIFT } from '#lib/jersey_ai_prompt'

const BODY_W = cmToPx(CLIENT_MOLD_CM.front.w, PRINT_DPI)
const BODY_H = cmToPx(CLIENT_MOLD_CM.front.h, PRINT_DPI)
const SLEEVE_W = cmToPx(CLIENT_MOLD_CM.sleeve.w, PRINT_DPI)
const SLEEVE_H = cmToPx(CLIENT_MOLD_CM.sleeve.h, PRINT_DPI)

/** Brand logo — wearer RIGHT chest (viewer LEFT), center ≈ nipple. */
export const BRAND_LOGO_FRONT_CENTER = { xRatio: 0.22, yRatio: 0.26 }
export const BRAND_LOGO_FRONT_MAX_W = 0.11

/** Client crest — wearer LEFT chest (viewer RIGHT). */
export const CLIENT_CREST_FRONT_CENTER = { xRatio: 0.72, yRatio: 0.26 }
export const CLIENT_CREST_FRONT_MAX_W = 0.13

export type CleanStampComposeInput = {
  palette: BrandPalette
  printShopLogoPng: Buffer
  referencePng?: Buffer
  prompt?: string
  clientBrief?: ClientBrief
  style?: string
  moldPanels?: MatrizComposeOptions['moldPanels']
  /** AI front crop — pattern base (full bleed). */
  frontAiPng?: Buffer
  /** AI back crop — typography layout preserved; GAD stamped above. */
  backAiPng?: Buffer
  sleeveLPng?: Buffer
  sleeveRPng?: Buffer
  /** front | back | both */
  teamNamePlacement?: TeamNamePlacement | string
}

async function solidPanel(w: number, h: number, background: string): Promise<Buffer> {
  return sharp({
    create: { width: w, height: h, channels: 4, background },
  })
    .png()
    .toBuffer()
}

async function coverFillPanel(
  artPng: Buffer,
  canvasW: number,
  canvasH: number,
  background: string
): Promise<Buffer> {
  const fitted = await sharp(artPng)
    .resize(canvasW, canvasH, { fit: 'cover', position: 'centre' })
    .png()
    .toBuffer()
  return sharp({
    create: { width: canvasW, height: canvasH, channels: 4, background },
  })
    .composite([{ input: fitted, left: 0, top: 0 }])
    .png()
    .toBuffer()
}

/**
 * Edge flood: only near-pure white outside the crest.
 * Must NOT use isBackgroundLikePixel (rgb>=235) — that leaks through AA gaps into
 * castle / lettering / ball whites inside the shield.
 */
function knockOutExteriorWhiteOnly(png: Buffer, whiteMin = 250): Buffer {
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

/**
 * Prepare client crest for stamp — trim + remove ONLY exterior pure-white canvas.
 * Preserves interior whites (castle, lettering, ball, stripes).
 */
async function prepareCrestStamp(crestPng: Buffer): Promise<Buffer> {
  let trimmed: Buffer
  try {
    trimmed = await sharp(crestPng).ensureAlpha().trim({ threshold: 12 }).png().toBuffer()
  } catch {
    trimmed = await sharp(crestPng).ensureAlpha().png().toBuffer()
  }
  return knockOutExteriorWhiteOnly(trimmed, 250)
}

async function placeCrestOnFront(
  panelPng: Buffer,
  crestPng: Buffer,
  _background: string
): Promise<Buffer> {
  const art = await prepareCrestStamp(crestPng)
  const canvas = bitmapFromPngBuffer(panelPng)
  const logo = bitmapFromPngBuffer(art)

  const maxW = Math.max(8, Math.floor(canvas.width * CLIENT_CREST_FRONT_MAX_W))
  const maxH = Math.max(8, Math.floor(canvas.height * CLIENT_CREST_FRONT_MAX_W * 1.25))
  const scale = Math.min(maxW / logo.width, maxH / logo.height)
  const w = Math.max(1, Math.floor(logo.width * scale))
  const h = Math.max(1, Math.floor(logo.height * scale))
  const cx = Math.floor(canvas.width * CLIENT_CREST_FRONT_CENTER.xRatio)
  const cy = Math.floor(canvas.height * CLIENT_CREST_FRONT_CENTER.yRatio)
  const dest: Rect = {
    x: Math.max(0, cx - Math.floor(w / 2)),
    y: Math.max(0, cy - Math.floor(h / 2)),
    w,
    h,
  }
  blitScaledWithAlpha(canvas, logo, dest)
  return bitmapToPngBuffer(canvas)
}

/** First scanline with non-near-white opaque ink (typography / graphics). */
function findContentTopY(bitmap: RgbaBitmap, whiteMin = 245): number {
  const { width, height, data } = bitmap
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) << 2
      if (data[p + 3] < 20) continue
      if (data[p] < whiteMin || data[p + 1] < whiteMin || data[p + 2] < whiteMin) {
        return y
      }
    }
  }
  return Math.floor(height * 0.12)
}

/**
 * Shift AI back content down so GAD fits above team name (gabarito).
 * Does not redraw typography — only translates the existing crop.
 */
async function shiftPanelContentDown(panelPng: Buffer, shiftPx: number, fillHex: string): Promise<Buffer> {
  if (shiftPx <= 0) return panelPng
  const meta = await sharp(panelPng).metadata()
  const w = meta.width ?? BODY_W
  const h = meta.height ?? BODY_H
  const keepH = Math.max(1, h - shiftPx)
  const kept = await sharp(panelPng)
    .extract({ left: 0, top: 0, width: w, height: keepH })
    .png()
    .toBuffer()
  return sharp({
    create: { width: w, height: h, channels: 4, background: fillHex },
  })
    .composite([{ input: kept, left: 0, top: shiftPx }])
    .png()
    .toBuffer()
}

async function applyBrandLogoAboveAiBack(
  panelPng: Buffer,
  logoPng: Buffer,
  background: string
): Promise<Buffer> {
  const logo = await preparePrintShopLogoBitmap(logoPng)
  const canvas0 = bitmapFromPngBuffer(panelPng)
  const maxW = Math.max(8, Math.floor(canvas0.width * PRINT_SHOP_LOGO_BACK_MAX_WIDTH_RATIO))
  const maxH = Math.max(8, Math.floor(canvas0.height * PRINT_SHOP_LOGO_BACK_MAX_WIDTH_RATIO * 1.15))
  const scale = Math.min(maxW / logo.width, maxH / logo.height)
  const logoW = Math.max(1, Math.floor(logo.width * scale))
  const logoH = Math.max(1, Math.floor(logo.height * scale))
  const gap = Math.max(8, Math.floor(canvas0.height * 0.012))

  const contentTop = findContentTopY(canvas0)
  const needTop = logoH + gap + Math.floor(canvas0.height * 0.035)
  const shift = Math.max(
    0,
    needTop - contentTop,
    Math.floor(canvas0.height * GAD_BACK_WITH_LOGO_EXTRA_SHIFT * 0.55)
  )

  let panel = await shiftPanelContentDown(panelPng, shift, background)
  const canvas = bitmapFromPngBuffer(panel)
  const newContentTop = findContentTopY(canvas)
  const logoTop = Math.max(
    Math.floor(canvas.height * 0.035),
    newContentTop - logoH - gap
  )
  const dest: Rect = {
    x: Math.floor((canvas.width - logoW) / 2),
    y: logoTop,
    w: logoW,
    h: logoH,
  }
  blitScaledWithAlpha(canvas, logo, dest)
  return bitmapToPngBuffer(canvas)
}

export async function applyBrandLogoCentered(
  panelPng: Buffer,
  side: 'front' | 'back',
  logoPng: Buffer
): Promise<Buffer> {
  if (side === 'back') {
    return applyPrintShopLogoToPanelPng(panelPng, 'back', logoPng)
  }

  const canvas = bitmapFromPngBuffer(panelPng)
  const logo = await preparePrintShopLogoBitmap(logoPng)
  const maxW = Math.max(8, Math.floor(canvas.width * BRAND_LOGO_FRONT_MAX_W))
  const maxH = Math.max(8, Math.floor(canvas.height * BRAND_LOGO_FRONT_MAX_W * 1.15))
  const scale = Math.min(maxW / logo.width, maxH / logo.height)
  const w = Math.max(1, Math.floor(logo.width * scale))
  const h = Math.max(1, Math.floor(logo.height * scale))
  const cx = Math.floor(canvas.width * BRAND_LOGO_FRONT_CENTER.xRatio)
  const cy = Math.floor(canvas.height * BRAND_LOGO_FRONT_CENTER.yRatio)
  const dest: Rect = {
    x: Math.max(0, cx - Math.floor(w / 2)),
    y: Math.max(0, cy - Math.floor(h / 2)),
    w,
    h,
  }
  blitScaledWithAlpha(canvas, logo, dest)
  return bitmapToPngBuffer(canvas)
}

async function composeFront(input: CleanStampComposeInput, background: string): Promise<Buffer> {
  // Prefer sleeve pattern as front base — no AI-baked crest to erase.
  // Fallback: lower half of AI front (below chest logos), then solid.
  let panel: Buffer
  const patternSrc = input.sleeveLPng?.length
    ? input.sleeveLPng
    : input.sleeveRPng?.length
      ? input.sleeveRPng
      : null

  if (patternSrc) {
    panel = await coverFillPanel(patternSrc, BODY_W, BODY_H, background)
  } else if (input.frontAiPng?.length) {
    const meta = await sharp(input.frontAiPng).metadata()
    const srcW = meta.width ?? BODY_W
    const srcH = meta.height ?? BODY_H
    const top = Math.floor(srcH * 0.42)
    const crop = await sharp(input.frontAiPng)
      .extract({ left: 0, top, width: srcW, height: Math.max(1, srcH - top) })
      .png()
      .toBuffer()
    panel = await coverFillPanel(crop, BODY_W, BODY_H, background)
  } else {
    panel = await solidPanel(BODY_W, BODY_H, background)
  }

  if (input.referencePng) {
    panel = await placeCrestOnFront(panel, input.referencePng, background)
  }
  if (teamNameOnFront(input.teamNamePlacement) && input.clientBrief?.clubName?.trim()) {
    const canvas = bitmapFromPngBuffer(panel)
    drawFrontTeamNameLarge(
      canvas,
      { x: 0, y: 0, w: BODY_W, h: BODY_H },
      input.clientBrief.clubName,
      input.palette
    )
    panel = bitmapToPngBuffer(canvas)
  }
  panel = await applyBrandLogoCentered(panel, 'front', input.printShopLogoPng)
  return panel
}

/**
 * Back: keep AI typography layout when available (team / number / player).
 * Only shift down if needed and overlay GAD above the team name — never redraw TTF over AI.
 * Fallback: local TTF if no AI back crop.
 */
async function composeBack(input: CleanStampComposeInput, background: string): Promise<Buffer> {
  if (input.backAiPng?.length) {
    let panel = await coverFillPanel(input.backAiPng, BODY_W, BODY_H, background)
    panel = await applyBrandLogoAboveAiBack(panel, input.printShopLogoPng, background)
    return panel
  }

  const canvas = createBitmap(BODY_W, BODY_H, hexToRgb(background))
  const rect: Rect = { x: 0, y: 0, w: BODY_W, h: BODY_H }
  const placement = normalizeTeamNamePlacement(input.teamNamePlacement)
  overlayBackBranding(canvas, rect, input.palette, input.prompt ?? '', input.clientBrief, {
    skipBaseFill: true,
    includeTypography: true,
    includeGraphics: false,
    style: input.style,
    includeTeamName: teamNameOnBack(placement),
  })

  let panelPng = bitmapToPngBuffer(canvas)
  panelPng = await applyPrintShopLogoToPanelPng(panelPng, 'back', input.printShopLogoPng)
  return panelPng
}

async function composeSleeve(crop: Buffer | undefined, background: string): Promise<Buffer> {
  if (!crop?.length) return solidPanel(SLEEVE_W, SLEEVE_H, background)
  return coverFillPanel(crop, SLEEVE_W, SLEEVE_H, background)
}

export async function composeCleanStampMold(
  input: CleanStampComposeInput
): Promise<MatrizComposeResult> {
  if (!input.printShopLogoPng?.length) {
    throw new Error('composeCleanStampMold: printShopLogoPng is required')
  }

  const background = resolveBodyPanelBackground(input.palette)
  const enabled = resolveEnabledPanels(input.moldPanels)
  const panelPrintPngs: { key: MoldPanelKey; buffer: Buffer }[] = []

  for (const spec of enabled) {
    let buffer: Buffer
    switch (spec.key) {
      case 'painel_frente':
        buffer = await composeFront(input, background)
        break
      case 'painel_costas':
        buffer = await composeBack(input, background)
        break
      case 'manga_e':
        buffer = await composeSleeve(input.sleeveLPng, background)
        break
      case 'manga_d':
        buffer = await composeSleeve(input.sleeveRPng, background)
        break
      default:
        continue
    }
    panelPrintPngs.push({ key: spec.key, buffer })
  }

  return {
    previewPng: panelPrintPngs[0]?.buffer ?? Buffer.alloc(0),
    printPdf: null,
    panelPrintPngs,
  }
}
