/**
 * Collar / gola styles for 3D mockup only.
 * Stored in art_generations.shirt_model (reuses existing column).
 */

export const COLLAR_STYLE_VALUES = [
  'gola_classica',
  'gola_v',
  'gola_padre',
  'gola_polo',
  'gola_italiana',
  'gola_canoa',
  /** Legacy aliases still accepted by the API */
  'gola_redonda',
  'oversized',
  'babylook',
  'long_manga',
] as const

export type CollarStyle = (typeof COLLAR_STYLE_VALUES)[number]

const COLLAR_PROMPT_EN: Record<string, string> = {
  gola_classica:
    'classic crew / round neck (gola clássica / careca) — standard football jersey round collar, ribbed, no placket, no buttons',
  gola_redonda:
    'classic crew / round neck (gola clássica / careca) — standard football jersey round collar, ribbed, no placket, no buttons',
  gola_v: 'V-neck football jersey collar — clear V cut at the front, ribbed edge, no buttons',
  gola_padre:
    'gola padre — short standing collar with a short front placket and a few visible buttons (priest/button collar typical of football kits)',
  gola_polo:
    'polo collar — fold-over polo collar with a short button placket at the front',
  gola_italiana:
    'Italian football collar (gola italiana) — low ribbed stand collar hugging the neck, no deep V, no polo fold',
  gola_canoa:
    'boat neck / gola canoa — wide horizontal open neckline across the shoulders, shallow depth',
  oversized: 'classic crew / round neck on an oversized jersey body',
  babylook: 'classic crew / round neck on a fitted jersey body',
  long_manga: 'classic crew / round neck on a long-sleeve jersey',
}

const CANONICAL_COLLARS = new Set([
  'gola_classica',
  'gola_v',
  'gola_padre',
  'gola_polo',
  'gola_italiana',
  'gola_canoa',
])

/** Canonical collar for prompts / UI (maps legacy shirtModel values). */
export function normalizeCollarStyle(raw: string | undefined | null): string {
  const v = (raw ?? '').trim()
  if (!v) return 'gola_classica'
  if (v === 'gola_redonda' || v === 'oversized' || v === 'babylook' || v === 'long_manga') {
    return 'gola_classica'
  }
  if (CANONICAL_COLLARS.has(v)) return v
  return 'gola_classica'
}

/** English instruction fragment for 3D mockup collar. */
export function resolveCollarPromptEn(shirtModel: string): string {
  const trimmed = shirtModel.trim()
  if (COLLAR_PROMPT_EN[trimmed]) return COLLAR_PROMPT_EN[trimmed]
  return COLLAR_PROMPT_EN[normalizeCollarStyle(trimmed)] ?? COLLAR_PROMPT_EN.gola_classica
}

/** True when the user explicitly filled playerNumber in the brief. */
export function hasExplicitPlayerNumber(brief?: { playerNumber?: string }): boolean {
  const raw = brief?.playerNumber?.trim()
  if (!raw) return false
  return /\d/.test(raw)
}
