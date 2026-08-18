/**
 * Canonical GAD mold anchors — single source of truth for production layout.
 * Do not duplicate these ratios in prompts or ad-hoc composers.
 *
 * Reference: gabarito GAD (print shop logo chest + crest box + back TIME/10/NOME).
 * @see api/docs/PROPOSTA_V2_ARQUITETURA_MODULAR.md
 */

export const GAD_PRODUCT_TEMPLATE = 'football_jersey_gad_v1' as const

/** Front — print shop logo center (wearer RIGHT = viewer LEFT), ~nipple. */
export const ANCHOR_BRAND_CHEST = {
  xRatio: 0.22,
  yRatio: 0.26,
  maxWidthRatio: 0.11,
} as const

/** Front — client crest center (wearer LEFT = viewer RIGHT). */
export const ANCHOR_CREST_CHEST = {
  xRatio: 0.72,
  yRatio: 0.26,
  maxWidthRatio: 0.13,
} as const

/** Front — large team name at diaphragm / belly. */
export const ANCHOR_FRONT_TEAM_BELLY = {
  centerYRatio: 0.46,
  maxWidthRatio: 0.82,
  maxHeightRatio: 0.1,
} as const

/**
 * Front — client reference as HERO art (cenário A / crest_centered).
 * Centered, visible margins on all 4 sides — not a tiny chest stamp.
 */
export const ANCHOR_CLIENT_ART_HERO = {
  centerXRatio: 0.5,
  centerYRatio: 0.46,
  maxWidthRatio: 0.52,
  maxHeightRatio: 0.5,
} as const

/** Back — top of print shop logo under shallow collar. */
export const ANCHOR_BACK_BRAND = {
  yRatio: 0.092,
  maxWidthRatio: 0.13,
} as const

/**
 * Back typography lives in jersey_typography_style (safe zone + Y ratios).
 * Extra shift when logo is present above the team block.
 */
export const ANCHOR_BACK_LOGO_EXTRA_SHIFT = 0.09
export const ANCHOR_BACK_LOGO_RESERVE_TOP = 0.14

export type AnchorCenter = {
  xRatio: number
  yRatio: number
  maxWidthRatio: number
}
