import type { BrandPalette } from '#models/art_generation'
import type { ClientBrief } from '#lib/prompt_builder'
import { colorModePromptLines } from '#lib/brand_palette'
import {
  normalizeArtLayout,
  isAllOverPattern,
  type ArtLayout,
} from '#lib/art_layout'
import {
  hasExplicitPlayerNumber,
  normalizeCollarStyle,
  resolveCollarPromptEn,
} from '#lib/collar_style'
import { resolveJerseyIdentity } from '#lib/jersey_brief_identity'

const STYLE_LABELS_EN: Record<string, string> = {
  cristao: 'Christian / faith-inspired sportswear',
  streetwear: 'bold urban football kit',
  anime: 'clean anime-inspired football kit',
  infantil: 'playful kids football kit',
  minimalista: 'minimal premium football kit',
  premium: 'premium athletic catalog kit',
  oversized: 'oversized football jersey presentation',
}

export type CatalogCompositePromptInput = {
  userPrompt: string
  style: string
  shirtModel: string
  palette: BrandPalette
  clientBrief?: ClientBrief
  artLayout?: ArtLayout | string
  patternBrief?: string
  /** Ignorado no layout do peito 3D — peito segue mockup3d.jpeg */
  teamNamePlacement?: string
  /** keep_reference (default) | apply_palette */
  colorMode?: string
}

/**
 * Ordem das imagens enviadas ao motor (OpenAI/Gemini):
 * 1 mockup3d | 2 logo | 3 referencia | 4 gabarito
 * Logo vem cedo de propósito — modelos tendem a priorizar as primeiras imagens.
 */
export function buildCatalogCompositePrompt(input: CatalogCompositePromptInput): string {
  const { team, number, player, sequence, quotedSequence } = resolveJerseyIdentity(input.clientBrief)
  const styleHint = STYLE_LABELS_EN[input.style] ?? input.style
  const layout = normalizeArtLayout(input.artLayout)
  const allOver = isAllOverPattern(layout)
  const notes = input.clientBrief?.productionNotes?.trim()
  const pattern = input.patternBrief?.trim()
  const freePrompt = input.userPrompt.trim()
  const collar = normalizeCollarStyle(input.shirtModel)
  const collarEn = resolveCollarPromptEn(input.shirtModel)
  const showShortsNumber = hasExplicitPlayerNumber(input.clientBrief)
  const gadBackLine = team
    ? `- Back: smaller Image 2 logo centered ABOVE team name "${team}".`
    : '- Back: smaller Image 2 logo centered on the upper back, just below the collar.'
  const frontWordmarkLine = team
    ? `You may set readable letters to "${team}" if needed, but KEEP the same underline/dash treatment from Image 1. Do not copy a different team name from Image 1.`
    : 'Do NOT copy team names or wordmarks from Image 1. Do not invent a team name.'
  const backTypographyLine = sequence.length
    ? `Straight horizontal football type — print ONLY: ${quotedSequence}.`
    : 'Back typography: NONE. Do not invent a team name, player number, or player name.'
  const gabaritoBackLine = sequence.length
    ? `Gabarito back: texts ${quotedSequence.replace(/ → /g, ', ')}; Image 2 logo centered ${team ? 'above team name' : 'on upper back'}.`
    : 'Gabarito back: no team name, no player number, no player name; Image 2 logo on upper back.'
  const omittedIdentityRules = [
    !number
      ? 'FORBIDDEN: any player number on 3D or gabarito (including "10" or copying Image 1).'
      : '',
    !player ? 'FORBIDDEN: placeholder player names such as "NOME" / "NAME".' : '',
    !team ? 'FORBIDDEN: placeholder team names such as "TIME" / "TEAM".' : '',
  ].filter(Boolean)

  return [
    'CONTEXTO E PRIORIDADES:',
    '',
    'OUTPUT: ONE single professional composite image, split vertically.',
    'LEFT = photorealistic 3D mockup. RIGHT = flat 2D sublimation matrix on the technical gabarito.',
    '',
    'INPUT IMAGES — EXACT ORDER (filenames match the attached files):',
    'Image 1 = mockup3d.jpeg → pose, mannequin, lighting, body, FRONT chest typography layout (underlines/dashes).',
    'Image 2 = logo.jpeg → print-shop / manufacturer emblem ONLY. Copy this artwork pixel-faithfully.',
    'Image 3 = referencia.jpeg → jersey pattern, colors, team crest aesthetics (NOT the manufacturer logo).',
    'Image 4 = gabarito.jpg → mandatory panel structure and cut lines for the RIGHT section.',
    '',
    '========== CRITICAL — Image 2 logo.jpeg ==========',
    'Image 2 is a standalone logo on a white background. You MUST paste THIS exact graphic into the kit.',
    'Copy shape, strokes, wordmark and proportions from Image 2. Do not redraw, simplify, or invent substitutes.',
    'FORBIDDEN substitutes: yellow triangles, diamonds, dots, generic icons, random badges, or any crest taken from Image 3.',
    'SEPARATION OF ROLES:',
    '- Image 2 (logo.jpeg) = manufacturer / print-shop mark → wearer RIGHT chest (viewer-left) + small on back above team name + gabarito manufacturer slots.',
    '- Image 3 team crest (e.g. shield/castle from the design reference) = wearer LEFT chest (viewer-right) only — NEVER use it as a replacement for Image 2.',
    'Even if Image 2 text reads like "GAD SPORT" / similar, still paste the GRAPHIC from Image 2; do not leave placeholder text from gabarito.jpg.',
    '',
    'SEÇÃO ESQUERDA: MOCKUP 3D',
    'From Image 1: keep exact pose, lighting, folds, camera and body.',
    'From Image 3: transfer jersey pattern/colors/textures onto the fabric.',
    allOver
      ? 'Pattern preference: all-over dynamic pattern on jersey + complementary sleeves.'
      : 'Pattern preference: crest-centered hierarchy with visible margins.',
    'MANDATORY 3D COLLAR:',
    `Collar style code: ${collar}.`,
    `The 3D jersey neckline MUST be: ${collarEn}.`,
    'Rebuild the 3D collar to match this style even if Image 1 shows a different neckline.',
    'LOGO ON 3D (Image 2 — mandatory):',
    '- Wearer RIGHT chest (viewer-left), nipple height: paste Image 2 logo.jpeg, crest-sized, sharp and readable.',
    gadBackLine,
    '- Never put Image 2 on sleeves.',
    '',
    'SHORTS / LEGS (3D only):',
    '- Athlete LEFT leg (viewer RIGHT) → ALWAYS Image 2 logo near the knee (standard football short badge).',
    showShortsNumber
      ? `- Athlete RIGHT leg (viewer LEFT) → large player number "${number}" near the knee (classic soccer short placement).`
      : '- Athlete RIGHT leg (viewer LEFT) → continuous shorts pattern only (no number).',
    'FORBIDDEN on shorts: club crest as a short badge, swooshes, invented icons.',
    '',
    'FRONT CHEST TYPOGRAPHY (authority = Image 1 mockup3d.jpeg):',
    'Preserve front wordmark layout from Image 1: position, size, underlines/dashes/rules, spacing.',
    frontWordmarkLine,
    'Ignore frontend teamNamePlacement for the 3D front — Image 1 wins for layout, not for invented names/numbers.',
    '',
    'BACK TYPOGRAPHY (3D):',
    backTypographyLine,
    ...omittedIdentityRules,
    '',
    'SEÇÃO DIREITA: MATRIZ 2D (Image 4 gabarito.jpg)',
    'Keep Image 4 panel positions: front, back, two sleeves, collar strip.',
    'Fill all panels with design/colors from Image 3.',
    'Gabarito front: replace manufacturer / GAD SPORT / logo-square slots with Image 2 logo.jpeg (exact graphic).',
    gabaritoBackLine,
    'Keep "PRODUTO OFICIAL ORIGINAL" on front panel.',
    'Mirror Image 1 front wordmark treatment (including underline/dash) onto the front gabarito panel.',
    '',
    'STUDIO BRIEF (must not override logo/Image1 rules):',
    freePrompt || 'Premium football catalog composite from the attached references.',
    pattern ? `Pattern details: ${pattern}` : '',
    notes ? `Production notes: ${notes}` : '',
    `Style: ${styleHint}. Collar style (3D): ${collar}.`,
    ...colorModePromptLines(input.palette, input.colorMode, 'en'),
    '',
    'FINAL CHECK:',
    '1) Image 2 logo visible on wearer-right chest (3D) — not triangles/diamonds.',
    '2) Image 2 logo in gabarito manufacturer slots.',
    '3) Image 1 front underline/dash preserved.',
    '4) Left=3D mockup, Right=gabarito matrix, one image.',
    `5) 3D collar matches ${collar}; left shorts leg has Image 2 logo.`,
  ]
    .filter(Boolean)
    .join('\n')
}

export function buildCatalogCompositeEnrichedPrompt(input: CatalogCompositePromptInput): string {
  const visualPrompt = buildCatalogCompositePrompt(input)
  return [
    '[EstampaFlow - modo catalog_composite_v1]',
    'Saida alvo: 1 imagem (mockup 3D esquerda + matriz gabarito direita).',
    'Ordem de imagens ao motor: 1 mockup3d.jpeg | 2 logo.jpeg | 3 referencia.jpeg | 4 gabarito.jpg.',
    '',
    '--- Prompt visual enviado ao motor de imagem ---',
    visualPrompt,
  ].join('\n')
}
