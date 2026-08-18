import type { BrandPalette } from '#models/art_generation'
import type { ClientBrief } from '#lib/prompt_builder'
import { colorModePromptLines } from '#lib/brand_palette'
import {
  normalizeArtLayout,
  isAllOverPattern,
  type ArtLayout,
} from '#lib/art_layout'
import { normalizeCollarStyle, resolveCollarPromptEn } from '#lib/collar_style'
import { resolveCollarBannerLabel } from '#lib/fixed_mockup_background'

/**
 * Camisa normal (t-shirt) — fluxo paralelo ao catalog_composite_v2 de futebol.
 * NÃO alterar catalog_composite_prompt_builder_v2.ts.
 *
 * teeReferenceMode:
 * - replace_logos (default / maioria): mockup traz pose+padrão+logos de outro cliente →
 *   DESCARTAR logos do mockup; INJETAR logo Image 3 no peito esquerdo + costas grande central.
 * - mockup_ready: mockup 3D já está correto → só fundo Image 4 + logo GAD (estamparia).
 *
 * TODO (bermudas / meias): desligado por enquanto.
 */

const STYLE_LABELS_EN: Record<string, string> = {
  cristao: 'Christian / faith-inspired casual wear',
  streetwear: 'bold urban t-shirt',
  anime: 'clean anime-inspired t-shirt',
  infantil: 'playful kids t-shirt',
  minimalista: 'minimal premium t-shirt',
  premium: 'premium casual catalog t-shirt',
  oversized: 'oversized casual t-shirt presentation',
}

export type TeeReferenceMode = 'replace_logos' | 'mockup_ready'

export function normalizeTeeReferenceMode(value?: string | null): TeeReferenceMode {
  return value === 'mockup_ready' ? 'mockup_ready' : 'replace_logos'
}

export type CatalogCompositeTeeV2PromptInput = {
  userPrompt: string
  style: string
  shirtModel: string
  palette: BrandPalette
  clientBrief?: ClientBrief
  artLayout?: ArtLayout | string
  patternBrief?: string
  teamNamePlacement?: string
  /** replace_logos (default) | mockup_ready */
  teeReferenceMode?: TeeReferenceMode | string
  /** keep_reference (default) | apply_palette */
  colorMode?: string
}

function sharedHeader(bannerLabel: string): string[] {
  return [
    'TECHNICAL SPECIFICATION — catalog composite TEE / normal shirt (must follow exactly).',
    '',
    'OUTPUT: ONE single professional composite image, split vertically.',
    'LEFT 30% of canvas width = photorealistic 3D mockup.',
    'RIGHT 70% of canvas width = flat 2D sublimation matrix (four rectangles).',
    'The 3D column must NOT exceed ~30% width; give the 2D matrix the remaining ~70%.',
    '',
    'INPUT IMAGES — EXACT ORDER:',
    'Image 1 = mockup3d.jpeg → pose, body, fabric folds, shirt pattern/colors (IGNORE its studio background/environment).',
    'Image 2 = logo.jpeg → GAD SPORT manufacturer / print-shop logo (3D ONLY).',
    'Image 3 = referencia.jpeg → customer logo OR design reference (role depends on MODE below).',
    'Image 4 = fundo.jpeg → branded GAD SPORT studio background for the 3D column ONLY (already has correct collar banner text).',
    '',
    '==================================================',
    'IDENTITY OF EACH IMAGE (DO NOT CONFUSE THEM)',
    '==================================================',
    'Image 2 and Image 3 are DIFFERENT graphics.',
    'Image 2 = GAD SPORT manufacturer logo (print shop).',
    'Image 3 = customer logo / customer artwork — NOT the manufacturer mark.',
    'Image 4 = studio background plate (mesh, blue bars, banner text) — NOT a shirt graphic.',
    'They are NOT interchangeable.',
    'Never replace one with the other.',
    'Never infer one from the other.',
    'Always preserve their identities.',
    'Never use the bare word "logo" alone — say "GAD SPORT manufacturer logo" or "customer logo".',
    '',
    '==================================================',
    'LEFT SIDE — 3D MOCKUP (~30% WIDTH, HIGHEST PRIORITY)',
    '==================================================',
    'The LEFT SIDE is the final production mockup (about 30% of total image width).',
    'ALWAYS show a photorealistic REAL HUMAN adult wearing a NORMAL short-sleeve T-SHIRT (casual tee), NOT a football kit.',
    'MANDATORY 3D DUAL VIEW:',
    'Show TWO human figures side by side in the LEFT column — same person / same shirt.',
    '- LEFT figure = FRONT view of the t-shirt.',
    '- RIGHT figure = BACK view of the t-shirt.',
    'Both figures must appear together. A front-only 3D mockup is INVALID.',
    'Crop / frame to the t-shirt torso and sleeves — NO shorts, NO bermuda, NO socks, NO cleats.',
    'FORBIDDEN on 3D: football shorts, athletic socks, football kit pants, mannequin, dress form, dummy, hollow torso, ghost body, floating shirt without a person.',
    'MANDATORY 3D BACKGROUND (Image 4):',
    'Use Image 4 as the FULL background/environment of the LEFT 3D column.',
    'Discard ANY environment from Image 1 (catalog borders, social headers, contact footers, studio plates).',
    'Keep Image 4 layout: top GAD SPORT mark, blue title banner, side “IMAGEM MERAMENTE ILUSTRATIVA”, mesh field, bottom blue bar.',
    `The blue banner text MUST remain exactly "${bannerLabel}" (already correct in Image 4) — do NOT rewrite, translate, or invent alternate wording.`,
    'CRITICAL — BLUE BANNER CLEARANCE (HIGHEST PRIORITY ON 3D):',
    `The entire blue title bar and every letter of "${bannerLabel}" must stay 100% visible and unobstructed.`,
    'Place BOTH figures FULLY BELOW the blue banner — heads, hair, shoulders, and shirts must NOT overlap, cover, or cut through the blue bar or its text.',
    'Leave a clear vertical gap between the bottom edge of the blue banner and the top of both heads.',
    'Scale both figures smaller / lower in the central mesh stage if needed so the banner stays free AND both front+back figures still fit side by side.',
    'FORBIDDEN: dropping the back-view figure to make room; head/neck/torso overlapping the blue banner; text hidden behind the model.',
    'Preserve Image 4 branding, jagged side accents, and bottom bar — do not crop them away.',
    'FORBIDDEN: locker rooms, stadiums, or any background other than Image 4 on the 3D side.',
  ]
}

function sharedCollar(collar: string, collarEn: string, bannerLabel: string): string[] {
  return [
    'MANDATORY 3D COLLAR (shirt only — not on 2D):',
    `Collar style code: ${collar}. Banner on Image 4: "${bannerLabel}".`,
    `The 3D t-shirt neckline MUST be: ${collarEn}.`,
    'Rebuild the 3D collar to match this style even if Image 1 shows a different neckline.',
    'Collar fabric follows the shirt pattern/colors. Do not invent a second collar on the 2D side.',
  ]
}

function sharedNoShorts(): string[] {
  return [
    // TODO bermudas/meias: when enabled, inject shorts rules and allow legs/socks.
    'NO SHORTS / NO SOCKS (current product scope):',
    'Do not render football shorts, casual shorts, legs below the shirt hem, socks, or shoes.',
    'Frame both figures so the garment ends at the t-shirt hem.',
  ]
}

function shared2dLayout(patternSource: 'image1' | 'image3'): string[] {
  const src =
    patternSource === 'image1'
      ? 'fabric pattern/colors from Image 1 (mockup shirt base) — NOT logos from Image 1, NOT Image 3 logo stamp'
      : 'pattern/colors derived from Image 3 when it is a full design; if Image 3 is only a crest/logo, use the fabric pattern/colors from Image 1 instead'
  return [
    '==================================================',
    'RIGHT SIDE — 2D SUBLIMATION (~70% WIDTH)',
    '==================================================',
    'This is production artwork. It DOES NOT represent a photographed shirt.',
    'Use the full ~70% right column for the four flat rectangles (NOT shirt drawings, NO collar/gola graphics).',
    'Image 4 fundo.jpeg is STRICTLY FORBIDDEN on the 2D side — never copy the studio background into the rectangles.',
    '',
    'MANDATORY 2D LAYOUT (do not invent another arrangement):',
    'TOP ROW: FRONT 60×80 | BACK 60×80 side by side (same height, same width).',
    'BOTTOM ROW: SLEEVE A 25×55 | SLEEVE B 25×55 side by side under the body panels (same height, same width).',
    '',
    'ASCII map of the RIGHT 70% only:',
    '+------------------+------------------+',
    '| FRONT 60×80      | BACK 60×80       |',
    '+------------------+------------------+',
    '| SLEEVE A 25×55   | SLEEVE B 25×55   |',
    '+------------------+------------------+',
    '',
    'FORBIDDEN layout: sleeves in a third vertical column beside FRONT/BACK.',
    'FORBIDDEN: tall skinny body panels — FRONT and BACK must read as ~60:80 (width:height ≈ 0.75).',
    'Labels may sit ABOVE each panel (outside art).',
    `FULL BLEED on every rectangle: ${src}. No white margins inside panels.`,
    '',
    'Image 2 GAD SPORT manufacturer logo is STRICTLY FORBIDDEN on every 2D rectangle.',
    'On 2D FRONT and BACK: NO text, NO logos, NO crest stamps — continuous pattern/colors only.',
    '',
    'FRONT panel: ONLY continuous full-bleed pattern/colors. FORBIDDEN: text, customer logo stamp, GAD logo.',
    'BACK panel: ONLY continuous full-bleed pattern/colors. FORBIDDEN: text, customer logo stamp, GAD logo.',
    'SLEEVES: full-bleed pattern only; vertical 25×55; no logos; no graphics; no collar.',
  ]
}

function sharedFailCommon(bannerLabel: string): string[] {
  return [
    '==================================================',
    'FAIL CONDITIONS (INVALID RESULT)',
    '==================================================',
    'The result is INVALID if ANY of the following happens:',
    '- Left 3D column much wider than ~30% (2D squeezed under ~60%).',
    '- 3D mockup uses a mannequin/dummy instead of a real human.',
    '- 3D side shows only ONE figure / missing the BACK-view human figure.',
    '- 3D shows football shorts, socks, cleats, or a full football kit.',
    '- 3D background is NOT Image 4.',
    `- 3D banner text is not exactly "${bannerLabel}".`,
    `- Any part of either figure overlaps or covers the blue banner or "${bannerLabel}".`,
    '- Image 4 studio background appears on the 2D rectangles.',
    '- 3D collar does not match the requested collar style.',
    '- Sleeves placed beside FRONT/BACK instead of in a bottom row under them.',
    '- FRONT/BACK panels look much taller/skinnier than 60:80.',
    '- GAD SPORT manufacturer logo missing from 3D front (viewer-left chest) or 3D back (below collar).',
    '- White square/plate/halo behind the GAD SPORT manufacturer logo on the 3D back.',
    '- GAD SPORT manufacturer logo appears anywhere on the 2D artwork.',
    '- Any text or logo stamped on FRONT/BACK 2D panels.',
  ]
}

/** Modo A — maioria: descartar logos do mockup e injetar logo do cliente. */
function buildReplaceLogosRules(): string[] {
  return [
    '==================================================',
    'MODE = replace_logos (DEFAULT — MOST COMMON)',
    '==================================================',
    'Image 1 is ONLY a pose + fabric pattern / color template.',
    'Image 1 often belongs to ANOTHER customer and still shows their logos/text/art.',
    'You MUST STRIP / DISCARD every logo, wordmark, crest, icon, runner graphic, city graphic, and text printed ON THE SHIRT in Image 1.',
    'Examples of content to REMOVE from Image 1 (non-exhaustive): brand names, event names, city names, chest logos, large back graphics, sponsor marks, previous customer crests.',
    'KEEP from Image 1 only: human pose, body language, fabric wrinkles/shadows, base color, all-over pattern/texture of the cloth.',
    '',
    'Image 3 = the CURRENT customer logo (exact circular crest / badge / mark). Paste it FRESH — do not redraw, invent, or stylize.',
    '',
    'MANDATORY FRONT FIGURE:',
    '- Athlete LEFT chest (viewer RIGHT) → paste Image 3 customer logo, chest-badge size (crest-like), sharp and readable.',
    '- Athlete RIGHT chest (viewer LEFT) → Image 2 GAD SPORT manufacturer logo (small).',
    'FORBIDDEN on front: ANY leftover logo/text/art from Image 1.',
    '',
    'MANDATORY BACK FIGURE:',
    '- Image 2 GAD SPORT manufacturer logo CENTERED just below the collar (small).',
    '- Image 3 customer logo as the DOMINANT BACK GRAPHIC: LARGE and CENTERED on the back (main print), roughly 40–55% of the usable back height.',
    'Knock out white canvas behind Image 2 and Image 3 when pasting onto fabric.',
    'FORBIDDEN on back: ANY leftover logo/text/art from Image 1 (including previous large back art).',
    'Do NOT invent football typography (team → number → player).',
    '',
    'EXTRA FAIL CONDITIONS for replace_logos:',
    '- Any original Image 1 logo/text/graphic still visible on the 3D shirt.',
    '- Image 3 customer logo missing from left chest (front) OR missing as large center back.',
    '- Image 3 used only on front and omitted on the back (or vice versa).',
    '- Image 3 redrawn / reinvented instead of pasted from the reference.',
  ]
}

/** Modo B — mockup já correto: só fundo + logo da estamparia. */
function buildMockupReadyRules(): string[] {
  return [
    '==================================================',
    'MODE = mockup_ready (mockup already final)',
    '==================================================',
    'Image 1 artwork on the shirt is ALREADY CORRECT for this job.',
    'PRESERVE every logo, wordmark, graphic and layout that appears ON THE SHIRT fabric in Image 1 (front and back).',
    'Do NOT replace front/back shirt graphics with Image 3.',
    'Image 3 may be ignored for 3D brand placement in this mode (or used only as a weak color hint if needed).',
    '',
    'ONLY CHANGE on 3D:',
    '1) Replace the environment with Image 4 studio background (mandatory).',
    '2) Ensure Image 2 GAD SPORT manufacturer logo appears:',
    '   - Front: small on athlete RIGHT chest (viewer LEFT), without covering the main Image 1 front art.',
    '   - Back: small centered just below the collar, without covering the main Image 1 back art.',
    '3) Match the requested collar style.',
    '',
    'FORBIDDEN in mockup_ready:',
    '- Erasing or swapping the customer art already on Image 1.',
    '- Inventing new large graphics from Image 3 on the 3D shirt.',
    '- Inventing football typography.',
    '',
    'EXTRA FAIL CONDITIONS for mockup_ready:',
    '- Image 1 shirt graphics were removed or replaced.',
    '- Image 3 was stamped as a new main front/back graphic over Image 1 art.',
  ]
}

/**
 * Ordem das imagens ao motor (igual V2 futebol):
 * 1 mockup3d | 2 logo GAD | 3 referencia | 4 fundo (por gola)
 */
export function buildCatalogCompositeTeeV2Prompt(input: CatalogCompositeTeeV2PromptInput): string {
  const mode = normalizeTeeReferenceMode(input.teeReferenceMode)
  const styleHint = STYLE_LABELS_EN[input.style] ?? input.style
  const layout = normalizeArtLayout(input.artLayout)
  const allOver = isAllOverPattern(layout)
  const notes = input.clientBrief?.productionNotes?.trim()
  const pattern = input.patternBrief?.trim()
  const freePrompt = input.userPrompt.trim()
  const collar = normalizeCollarStyle(input.shirtModel)
  const collarEn = resolveCollarPromptEn(input.shirtModel)
  const bannerLabel = resolveCollarBannerLabel(input.shirtModel)

  const modeRules = mode === 'mockup_ready' ? buildMockupReadyRules() : buildReplaceLogosRules()
  const patternSource: 'image1' | 'image3' = mode === 'mockup_ready' ? 'image1' : 'image1'

  return [
    ...sharedHeader(bannerLabel),
    'From Image 1 keep pose / fabric realism; artwork treatment depends on MODE below.',
    allOver ? 'Pattern language: all-over fabric.' : 'Pattern language: art-centered placements on fabric.',
    '',
    ...sharedCollar(collar, collarEn, bannerLabel),
    '',
    ...modeRules,
    '',
    ...sharedNoShorts(),
    '',
    'FAILURE TO PLACE THE GAD SPORT manufacturer logo ON 3D FRONT CHEST AND 3D BACK IS AN INVALID RESULT.',
    'FAILURE TO SHOW BOTH FRONT AND BACK HUMAN FIGURES ON THE 3D SIDE IS AN INVALID RESULT.',
    'FAILURE TO USE A REAL HUMAN MODEL, OR TO SHOW SHORTS/SOCKS WHEN FORBIDDEN, IS AN INVALID RESULT.',
    'FAILURE TO RENDER THE REQUESTED 3D COLLAR STYLE IS AN INVALID RESULT.',
    'FAILURE TO USE Image 4 AS THE 3D BACKGROUND (or rewriting the banner text) IS AN INVALID RESULT.',
    `FAILURE IF ANY PART OF EITHER FIGURE COVERS THE BLUE BANNER OR THE TEXT "${bannerLabel}" IS AN INVALID RESULT.`,
    '',
    ...shared2dLayout(patternSource),
    '',
    ...sharedFailCommon(bannerLabel),
    '',
    'STUDIO BRIEF (must not override identity / branding / 2D layout / MODE rules above):',
    freePrompt ||
      (mode === 'mockup_ready'
        ? 'Keep Image 1 shirt art; apply Image 4 background + GAD manufacturer logo only.'
        : 'Strip Image 1 logos; place Image 3 customer logo on left chest + large center back; keep fabric pattern; apply Image 4 + GAD.'),
    pattern ? `Pattern details: ${pattern}` : '',
    notes ? `Production notes: ${notes}` : '',
    `Mode: ${mode}. Style: ${styleHint}. Collar style (3D): ${collar}. Banner: "${bannerLabel}".`,
    ...colorModePromptLines(input.palette, input.colorMode, 'en'),
    '',
    'FINAL CHECK:',
    '1) Split ≈ 30% 3D | 70% 2D.',
    '2) 3D = TWO real humans (FRONT left + BACK right) in NORMAL t-shirts on Image 4.',
    '3) No shorts, no socks.',
    `4) 3D banner reads exactly "${bannerLabel}" and stays fully visible.`,
    '5) 2D grid: FRONT|BACK on top, SLEEVE A|SLEEVE B below.',
    mode === 'mockup_ready'
      ? '6) Image 1 shirt art preserved; GAD added; environment is Image 4.'
      : '6) Image 1 logos gone; Image 3 on left chest + large center back; GAD on front/back; fabric pattern from Image 1 kept.',
    `7) 3D collar matches ${collar}.`,
    '8) 2D FRONT/BACK: pattern/colors only — zero logos/text.',
  ]
    .filter(Boolean)
    .join('\n')
}

export function buildCatalogCompositeTeeV2EnrichedPrompt(
  input: CatalogCompositeTeeV2PromptInput
): string {
  const visualPrompt = buildCatalogCompositeTeeV2Prompt(input)
  const collar = normalizeCollarStyle(input.shirtModel)
  const bannerLabel = resolveCollarBannerLabel(input.shirtModel)
  const mode = normalizeTeeReferenceMode(input.teeReferenceMode)
  const modeNote =
    mode === 'mockup_ready'
      ? 'mockup_ready: preservar arte do Image 1; so fundo Image 4 + GAD'
      : 'replace_logos: descartar logos do Image 1; injetar logo Image 3 peito esq + costas grande'
  return [
    '[EstampaFlow - modo catalog_composite_tee_v2]',
    `teeReferenceMode=${mode}`,
    'Layout: 30% mockup3D humano (camisa normal) | 70% 2D. 2D grid: FRONT|BACK em cima, MANGA|MANGA embaixo.',
    `3D: dois humanos frente+costas em t-shirt; SEM bermuda/meia; fundo Image 4 "${bannerLabel}"; gola=${collar}. ${modeNote}.`,
    'Ordem: 1 mockup3d.jpeg | 2 logo.jpeg (GAD) | 3 referencia.jpeg | 4 fundo.jpeg (por gola).',
    // TODO bermudas/meias
    '',
    '--- Prompt visual enviado ao motor de imagem ---',
    visualPrompt,
  ].join('\n')
}
