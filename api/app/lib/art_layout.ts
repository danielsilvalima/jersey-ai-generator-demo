/**
 * Art layout modes — crest (default) vs all-over pattern (dynamic jersey ink).
 * See api/docs/DIRETRIZES_ARTE_DINAMICA_E_MARCA.md
 */

export const ART_LAYOUTS = ['crest_centered', 'all_over_pattern'] as const

export type ArtLayout = (typeof ART_LAYOUTS)[number]

export function normalizeArtLayout(value: unknown): ArtLayout {
  if (value === 'all_over_pattern') return 'all_over_pattern'
  return 'crest_centered'
}

export function isAllOverPattern(layout?: ArtLayout | string | null): boolean {
  return normalizeArtLayout(layout) === 'all_over_pattern'
}

/** Front placement ratios for all-over (near full-bleed; small inset for armhole). */
export const ALL_OVER_FRONT_ART = {
  maxWRatio: 0.96,
  maxHRatio: 0.94,
  topYRatio: 0.03,
} as const

export function buildPatternBriefPromptBlock(patternBrief: string): string {
  const text = patternBrief.trim()
  if (!text) return ''
  return [
    'PATTERN BRIEF (operator description — apply as print pattern language):',
    text,
    'Use this as color/layout guidance for decorative ink on the panels.',
    'Do NOT interpret this as a request for a 3D jersey mockup or product photo.',
  ].join(' ')
}

export function buildAllOverLayoutPromptRules(primary: string, secondary: string): string {
  return [
    'ART LAYOUT: ALL-OVER PATTERN (ABSOLUTE PRIORITY).',
    `Front panel: fill the white rectangle with a sports all-over print pattern using ${primary} / ${secondary} (and accent if any).`,
    'The attached client reference is INSPIRATION for colors, shapes and crest motifs — do NOT leave large empty primary margins; do NOT shrink the design to a tiny centered crest.',
    'Optional small crest motif may appear as a secondary stamp, but the PATTERN must dominate the front panel edge-to-edge (or near edge-to-edge).',
    'Back panel: KEEP CLEAN for typography — solid primary background preferred; team name top, large number center, player name below. Do not cover the number with busy pattern.',
    'SLEEVES: continue the SAME pattern language as the front (angle, colors, density, stroke style).',
    'Sleeves must look like a continuation of the jersey pattern when sewn — NOT a different motif family.',
    'Do NOT paste the client crest or logos onto sleeves.',
    'Panels remain four SEPARATE rectangles on the black sheet (no ink leaking between panels), but share the same pattern language.',
  ].join(' ')
}

export function buildCrestCenteredFrontRule(primary: string): string {
  return `Front panel: use the attached reference as content inspiration only; extract the main illustration, scale it down, and keep visible ${primary} background margin on all four sides.`
}
