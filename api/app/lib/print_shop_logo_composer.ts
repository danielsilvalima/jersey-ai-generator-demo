import sharp from 'sharp'
import {
  ANCHOR_BACK_BRAND,
  ANCHOR_BACK_LOGO_EXTRA_SHIFT,
  ANCHOR_BACK_LOGO_RESERVE_TOP,
  ANCHOR_BRAND_CHEST,
} from '#lib/composer/anchors_gad'
import {
  bitmapFromPngBuffer,
  bitmapToPngBuffer,
  blitScaledWithAlpha,
  type Rect,
  type RgbaBitmap,
} from '#lib/rgba_bitmap'

/** Largura máxima da logo — gabarito GAD. */
export const PRINT_SHOP_LOGO_FRONT_MAX_WIDTH_RATIO = ANCHOR_BRAND_CHEST.maxWidthRatio
export const PRINT_SHOP_LOGO_BACK_MAX_WIDTH_RATIO = ANCHOR_BACK_BRAND.maxWidthRatio

const FRONT_ANCHOR = {
  xRatio: ANCHOR_BRAND_CHEST.xRatio,
  yRatio: ANCHOR_BRAND_CHEST.yRatio,
}
const BACK_ANCHOR = { yRatio: ANCHOR_BACK_BRAND.yRatio }

export function buildPrintShopLogoMotorPrompt(): string {
  const reservePct = Math.round(ANCHOR_BACK_LOGO_RESERVE_TOP * 100)
  const shiftPct = Math.round(ANCHOR_BACK_LOGO_EXTRA_SHIFT * 100)
  return [
    'PRINT SHOP LOGO (second attached image — MUST appear on the sheet):',
    'Image 1 = client reference artwork. Image 2 = print shop logo — reproduce exactly (shape and colors), do not replace with text or a different crest.',
    `FRONT panel: place logo on wearer RIGHT chest (viewer-left), at nipple height (~${Math.round(FRONT_ANCHOR.yRatio * 100)}% from panel top), small (~${Math.round(PRINT_SHOP_LOGO_FRONT_MAX_WIDTH_RATIO * 100)}% of panel width).`,
    'Keep main reference artwork LOWER at diaphragm (~43–46% from top) — logo and reference must NOT overlap.',
    `BACK panel: place the same logo centered above the team name, with clear space below the collar/neck zone (~${reservePct}% from top) — do not crowd the collar.`,
    `Shift team name + number + player name DOWN ~${shiftPct}% as a block if needed to leave room for the logo above the team name.`,
  ].join(' ')
}

export function buildPrintShopLogoPlacementPrompt(): string {
  return buildPrintShopLogoMotorPrompt()
}

async function trimLogoPng(logoPng: Buffer): Promise<Buffer> {
  try {
    return await sharp(logoPng).trim({ threshold: 20 }).png().toBuffer()
  } catch {
    return logoPng
  }
}

/** Knock out near-white / near-primary so brand marks sit cleanly on jersey ink. */
export async function knockoutLogoBackground(logoPng: Buffer, threshold = 235): Promise<Buffer> {
  const { data, info } = await sharp(logoPng).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width, height } = info
  for (let i = 0; i < width * height; i++) {
    const p = i << 2
    const r = data[p]
    const g = data[p + 1]
    const b = data[p + 2]
    if (r >= threshold && g >= threshold && b >= threshold) {
      data[p + 3] = 0
    }
  }
  return sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer()
}

export async function preparePrintShopLogoBitmap(logoPng: Buffer): Promise<RgbaBitmap> {
  const trimmed = await trimLogoPng(logoPng)
  const knocked = await knockoutLogoBackground(trimmed)
  return bitmapFromPngBuffer(knocked)
}

function fitLogoRect(panel: Rect, logo: RgbaBitmap, side: 'front' | 'back'): Rect {
  const maxWRatio =
    side === 'front' ? PRINT_SHOP_LOGO_FRONT_MAX_WIDTH_RATIO : PRINT_SHOP_LOGO_BACK_MAX_WIDTH_RATIO
  const maxW = Math.max(8, Math.floor(panel.w * maxWRatio))
  const maxH = Math.max(8, Math.floor(panel.h * maxWRatio * 1.15))
  // Allow upscale: panels are full print DPI (~7087px), logos are often small uploads.
  const scale = Math.min(maxW / logo.width, maxH / logo.height)
  const w = Math.max(1, Math.floor(logo.width * scale))
  const h = Math.max(1, Math.floor(logo.height * scale))

  if (side === 'front') {
    // Center of logo at nipple (wearer RIGHT = viewer LEFT).
    const cx = panel.x + Math.floor(panel.w * FRONT_ANCHOR.xRatio)
    const cy = panel.y + Math.floor(panel.h * FRONT_ANCHOR.yRatio)
    return {
      x: Math.max(panel.x, cx - Math.floor(w / 2)),
      y: Math.max(panel.y, cy - Math.floor(h / 2)),
      w,
      h,
    }
  }

  const x = panel.x + Math.floor((panel.w - w) / 2)
  const y = panel.y + Math.floor(panel.h * BACK_ANCHOR.yRatio)
  return { x, y, w, h }
}

export function overlayPrintShopLogoOnBodyPanel(
  canvas: RgbaBitmap,
  panel: Rect,
  side: 'front' | 'back',
  logo: RgbaBitmap
): void {
  const dest = fitLogoRect(panel, logo, side)
  blitScaledWithAlpha(canvas, logo, dest)
}

export async function applyPrintShopLogoToPanelPng(
  panelPng: Buffer,
  side: 'front' | 'back',
  logoPng: Buffer
): Promise<Buffer> {
  const canvas = bitmapFromPngBuffer(panelPng)
  const logo = await preparePrintShopLogoBitmap(logoPng)
  overlayPrintShopLogoOnBodyPanel(
    canvas,
    { x: 0, y: 0, w: canvas.width, h: canvas.height },
    side,
    logo
  )
  return bitmapToPngBuffer(canvas)
}
