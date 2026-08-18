import type { JerseyFont, TtfTextRenderOptions } from '#lib/ttf_text_renderer'

export type BackTypographyStyle = {
  teamFont: JerseyFont
  nameFont: JerseyFont
  numberFont: JerseyFont
  /** Vertical anchor within safe zone (0 = top of safe rect). */
  teamNameYRatio: number
  numberYRatio: number
  nameYRatio: number
  teamHeightRatio: number
  nameHeightRatio: number
  /** Max width as fraction of the typography safe rect (not full panel). */
  numberMaxWidthRatio: number
  /** Max height as fraction of typography safe rect. */
  numberMaxHeightRatio: number
  textScaleX: number
  textBoldPx: number
}

/**
 * Horizontal inset for back typography — GAD mold armhole cutouts in CorelDRAW.
 * PNG is rectangular; the production mold eats the upper side corners.
 */
export const BACK_TYPO_SAFE_ZONE = {
  horizontalRatio: 0.18,
  topRatio: 0.1,
  bottomRatio: 0.1,
} as const

/** Usable center column for team / number / player on back panel (GAD mold safe zone). */
export function backTypographySafeRect(outer: {
  x: number
  y: number
  w: number
  h: number
}): { x: number; y: number; w: number; h: number } {
  const padX = Math.max(8, Math.floor(outer.w * BACK_TYPO_SAFE_ZONE.horizontalRatio))
  const padTop = Math.max(6, Math.floor(outer.h * BACK_TYPO_SAFE_ZONE.topRatio))
  const padBottom = Math.max(6, Math.floor(outer.h * BACK_TYPO_SAFE_ZONE.bottomRatio))
  return {
    x: outer.x + padX,
    y: outer.y + padTop,
    w: Math.max(1, outer.w - padX * 2),
    h: Math.max(1, outer.h - padTop - padBottom),
  }
}

/** Football jersey back layout — calibrated to GAD sublimation mold (PROJECT.md). */
const DEFAULT_BACK_TYPO: BackTypographyStyle = {
  teamFont: 'BebasNeue',
  nameFont: 'BebasNeue',
  numberFont: 'BowlbyOneSC',
  teamNameYRatio: 0.24,
  numberYRatio: 0.55,
  nameYRatio: 0.85,
  teamHeightRatio: 0.055,
  nameHeightRatio: 0.055,
  numberMaxWidthRatio: 0.92,
  numberMaxHeightRatio: 0.48,
  textScaleX: 1.04,
  textBoldPx: 2,
}

const STYLE_OVERRIDES: Record<string, Partial<BackTypographyStyle>> = {}

export function resolveBackTypographyStyle(style?: string): BackTypographyStyle {
  const overrides = style ? STYLE_OVERRIDES[style] ?? {} : {}
  return { ...DEFAULT_BACK_TYPO, ...overrides }
}

export function backTypographyRenderOptions(
  typo: BackTypographyStyle
): TtfTextRenderOptions {
  return {
    scaleX: typo.textScaleX,
    boldPx: typo.textBoldPx,
  }
}
