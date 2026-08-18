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
import { resolveCollarBannerLabel } from '#lib/fixed_mockup_background'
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

export type CatalogCompositeV2PromptInput = {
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
 * 1 mockup3d | 2 logo GAD | 3 referencia (brasão) | 4 fundo (por gola)
 * Canvas: ~30% 3D | ~70% 2D.
 * 2D grid: FRONT|BACK (60×80) em cima; SLEEVE|SLEEVE (25×55) embaixo lado a lado.
 * 3D: humano real; GAD peito direito + costas acima do time; brasão peito esquerdo;
 *     bermudas: logo GAD na perna esquerda; número na perna direita (se preenchido);
 *     gola conforme shirtModel; fundo fixo Image 4 (CAMISA + gola).
 * 2D: frente/costas só padrão/cores; sem escrita/brasão/logo/gola.
 */
export function buildCatalogCompositeV2Prompt(input: CatalogCompositeV2PromptInput): string {
  const { team, number, player, sequence, quotedSequence } = resolveJerseyIdentity(input.clientBrief)
  const styleHint = STYLE_LABELS_EN[input.style] ?? input.style
  const layout = normalizeArtLayout(input.artLayout)
  const allOver = isAllOverPattern(layout)
  const notes = input.clientBrief?.productionNotes?.trim()
  const pattern = input.patternBrief?.trim()
  const freePrompt = input.userPrompt.trim()
  const collar = normalizeCollarStyle(input.shirtModel)
  const collarEn = resolveCollarPromptEn(input.shirtModel)
  const bannerLabel = resolveCollarBannerLabel(input.shirtModel)
  const showShortsNumber = hasExplicitPlayerNumber(input.clientBrief)
  const crestIdentity = team
    ? `Image 3 = club crest for "${team}" (brasão from referencia) — NOT the manufacturer mark.`
    : 'Image 3 = club crest / brasão from referencia — NOT the manufacturer mark.'
  const backViewLine = team
    ? '- RIGHT figure = BACK view (back typography + manufacturer logo above team name).'
    : '- RIGHT figure = BACK view (manufacturer logo on upper back; no invented team name).'
  const gadBackAnchor = team
    ? [
        `Image 2 GAD SPORT manufacturer logo must be CENTERED between the collar and the team name "${team}".`,
        `Exactly ABOVE the team name "${team}" (not beside, not below, not on sleeves).`,
      ]
    : [
        'Image 2 GAD SPORT manufacturer logo must be CENTERED on the upper back, just below the collar (not on sleeves).',
      ]
  const backTypographyLine = sequence.length
    ? `Back typography — print ONLY these, in this exact order (omit anything not listed): ${quotedSequence}.`
    : 'Back typography: NONE. Do not invent a team name, player number, or player name.'
  const omittedIdentityRules = [
    !number
      ? 'FORBIDDEN on 3D jersey (front, back, sleeves) and shorts: any player number — including "10", "07", or copying a number from Image 1.'
      : '',
    !player
      ? 'FORBIDDEN on 3D: placeholder player names such as "NOME" / "NAME", or copying a player name from Image 1.'
      : '',
    !team
      ? 'FORBIDDEN on 3D: placeholder team names such as "TIME" / "TEAM", or copying a team name from Image 1.'
      : '',
  ].filter(Boolean)
  const namedBackTexts = [team, number, player].filter(Boolean).map((part) => `"${part}"`)
  const inventedBackTexts = [
    !number ? 'any player number including "10"' : '',
    !player ? '"NOME"' : '',
    !team ? '"TIME"' : '',
  ].filter(Boolean)
  const back2dForbid = [...namedBackTexts, ...inventedBackTexts].join(' / ')
  const gadBackFail = team
    ? '- GAD SPORT manufacturer logo missing from 3D back (centered above team name).'
    : '- GAD SPORT manufacturer logo missing from 3D back (centered on upper back below collar).'
  const jerseyNumberFail = number
    ? `- 3D back missing player number "${number}".`
    : '- 3D jersey (front or back) shows a player number when none was requested (do not copy Image 1).'
  const backFinalCheck = sequence.length
    ? team
      ? `8) 3D back: GAD SPORT manufacturer logo centered above "${team}"; typography ONLY ${quotedSequence}.`
      : `8) 3D back: GAD SPORT manufacturer logo on upper back; typography ONLY ${quotedSequence}.`
    : '8) 3D back: GAD SPORT manufacturer logo on upper back; no team name, no number, no player name.'

  const shortsRules = showShortsNumber
    ? [
        'MANDATORY FRONT — SHORTS / LEGS:',
        '- Athlete LEFT leg (viewer RIGHT) → ALWAYS Image 2 GAD SPORT manufacturer logo, small and sharp, placed near the knee like a standard football short badge.',
        `- Athlete RIGHT leg (viewer LEFT) → large football-kit player number "${number}" near the knee (classic soccer short number placement, same style family as the back number).`,
        'FORBIDDEN on shorts/legs: club crest, Nike/Adidas-like swooshes, invented icons, extra badges, third marks, or text other than that player number.',
      ]
    : [
        'MANDATORY FRONT — SHORTS / LEGS:',
        '- Athlete LEFT leg (viewer RIGHT) → ALWAYS Image 2 GAD SPORT manufacturer logo, small and sharp, placed near the knee like a standard football short badge.',
        '- Athlete RIGHT leg (viewer LEFT) → continuous shorts pattern ONLY (no number, no crest, no extra marks).',
        'FORBIDDEN on shorts/legs: club crest, player numbers, Nike/Adidas-like swooshes, invented icons, extra badges, or text.',
      ]

  return [
    'TECHNICAL SPECIFICATION — catalog composite (must follow exactly).',
    '',
    'OUTPUT: ONE single professional composite image, split vertically.',
    'LEFT 30% of canvas width = photorealistic 3D mockup.',
    'RIGHT 70% of canvas width = flat 2D sublimation matrix (four rectangles).',
    'The 3D column must NOT exceed ~30% width; give the 2D matrix the remaining ~70%.',
    '',
    'INPUT IMAGES — EXACT ORDER:',
    'Image 1 = mockup3d.jpeg → pose, body, fabric folds (IGNORE its background/environment AND ignore names/numbers printed on that mockup unless they match BACK TYPOGRAPHY below).',
    'Image 2 = logo.jpeg → GAD SPORT manufacturer logo (3D ONLY).',
    'Image 3 = referencia.jpeg → jersey pattern, colors, club crest / brasão.',
    'Image 4 = fundo.jpeg → branded GAD SPORT studio background for the 3D column ONLY (already has correct collar banner text).',
    '',
    '==================================================',
    'IDENTITY OF EACH IMAGE (DO NOT CONFUSE THEM)',
    '==================================================',
    'Image 2 and Image 3 are DIFFERENT graphics.',
    'Image 2 = GAD SPORT manufacturer logo.',
    crestIdentity,
    'Image 4 = studio background plate (mesh, blue bars, banner text) — NOT a jersey graphic.',
    'They are NOT interchangeable.',
    'Never replace one with the other.',
    'Never infer one from the other.',
    'Always preserve their identities.',
    'Never use the bare word "logo" for either mark — always "GAD SPORT manufacturer logo" or "club crest".',
    '',
    '==================================================',
    'LEFT SIDE — 3D MOCKUP (~30% WIDTH, HIGHEST PRIORITY)',
    '==================================================',
    'The LEFT SIDE is the final production mockup (about 30% of total image width).',
    'ALWAYS show a photorealistic REAL HUMAN athlete (adult football player) wearing the full kit.',
    'MANDATORY 3D DUAL VIEW (same as classic catalog mockups):',
    'Show TWO full-body athletes side by side in the LEFT column — both the same player/kit.',
    '- LEFT figure = FRONT view (chest logos, shorts front).',
    backViewLine,
    'Both figures must appear together. A front-only 3D mockup is INVALID.',
    'FORBIDDEN on 3D: mannequin, dress form, dummy, hollow torso, ghost body, floating jersey without a person.',
    'MANDATORY 3D BACKGROUND (Image 4):',
    'Use Image 4 as the FULL background/environment of the LEFT 3D column.',
    'Discard the locker room / stadium / any environment from Image 1.',
    'Keep Image 4 layout: top GAD SPORT mark, blue title banner, side “IMAGEM MERAMENTE ILUSTRATIVA”, mesh field, bottom blue bar.',
    `The blue banner text MUST remain exactly "${bannerLabel}" (already correct in Image 4) — do NOT rewrite, translate, or invent alternate wording.`,
    'CRITICAL — BLUE BANNER CLEARANCE (HIGHEST PRIORITY ON 3D):',
    `The entire blue title bar and every letter of "${bannerLabel}" must stay 100% visible and unobstructed.`,
    'Place BOTH athletes FULLY BELOW the blue banner — heads, hair, shoulders, and kits must NOT overlap, cover, or cut through the blue bar or its text.',
    'Leave a clear vertical gap between the bottom edge of the blue banner and the top of both athlete heads.',
    'Scale both athletes smaller / lower in the central mesh stage if needed so the banner stays free AND both front+back figures still fit side by side.',
    'FORBIDDEN: dropping the back-view athlete to make room; head/neck/torso overlapping the blue banner; text hidden behind the model.',
    'Preserve Image 4 branding, jagged side accents, and bottom bar — do not crop them away.',
    'FORBIDDEN: locker rooms, stadiums, benches, hanging kits, or any background other than Image 4 on the 3D side.',
    'From Image 1 keep only: athlete pose/body language, kit realism, wrinkles, shadows, fabric (adapt poses naturally; keep front+back dual layout).',
    'Do NOT copy team names, player numbers, player names, or front wordmarks from Image 1 unless they appear in BACK TYPOGRAPHY below.',
    allOver ? 'Pattern language (reference): all-over.' : 'Pattern language (reference): crest-centered.',
    'Image 1 may contain placeholder marks (diamonds, triangles, tiny towers). REPLACE those placeholders with the mandatory branding below.',
    '',
    'MANDATORY 3D COLLAR (jersey only — not on 2D):',
    `Collar style code: ${collar}. Banner on Image 4: "${bannerLabel}".`,
    `The 3D jersey neckline MUST be: ${collarEn}.`,
    'Rebuild the 3D collar to match this style even if Image 1 shows a different neckline.',
    'Collar fabric follows the jersey pattern/colors. Do not invent a second collar on the 2D side.',
    '',
    'MANDATORY FRONT FIGURE — JERSEY (both marks must appear simultaneously):',
    '- Athlete LEFT chest (viewer RIGHT) → Image 3 club crest.',
    '- Athlete RIGHT chest (viewer LEFT) → Image 2 GAD SPORT manufacturer logo.',
    'Paste the exact graphic from Image 2 (shape, strokes, wordmark "GAD SPORT"). Do not redraw or invent substitutes.',
    'FORBIDDEN substitutes for Image 2: yellow/dark diamonds, triangles, dots, generic badges, swooshes, or the club crest.',
    'Do NOT replace the club crest with the GAD SPORT manufacturer logo, or vice versa.',
    '',
    ...shortsRules,
    '',
    'MANDATORY BACK FIGURE:',
    'The RIGHT athlete must show the jersey BACK clearly (not a 3/4 front pose).',
    ...gadBackAnchor,
    'Never omit it. Never replace it with the club crest or any placeholder icon.',
    'This mark must be clearly visible and readable.',
    'Image 2 is black artwork on a white canvas — on the 3D back, KNOCK OUT that white canvas completely.',
    'Paste ONLY the black ink (icon + "GAD SPORT" wordmark) onto the jersey fabric; the pattern must show through around the strokes.',
    'FORBIDDEN on 3D back: white square, white plate, white halo, white rectangle, or any opaque white box behind the mark.',
    backTypographyLine,
    ...omittedIdentityRules,
    '',
    'FAILURE TO PLACE THE GAD SPORT manufacturer logo ON 3D FRONT CHEST AND 3D BACK IS AN INVALID RESULT.',
    'FAILURE TO SHOW BOTH FRONT AND BACK HUMAN FIGURES ON THE 3D SIDE IS AN INVALID RESULT.',
    'FAILURE TO USE A REAL HUMAN MODEL, OR TO MISS THE LEFT-LEG GAD LOGO ON SHORTS, IS AN INVALID RESULT.',
    'FAILURE TO RENDER THE REQUESTED 3D COLLAR STYLE IS AN INVALID RESULT.',
    'FAILURE TO USE Image 4 AS THE 3D BACKGROUND (or rewriting the banner text) IS AN INVALID RESULT.',
    `FAILURE IF ANY PART OF EITHER ATHLETE COVERS THE BLUE BANNER OR THE TEXT "${bannerLabel}" IS AN INVALID RESULT.`,
    '',
    '==================================================',
    'RIGHT SIDE — 2D SUBLIMATION (~70% WIDTH)',
    '==================================================',
    'This is production artwork. It DOES NOT represent a photographed jersey.',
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
    'FORBIDDEN: tall skinny body panels — FRONT and BACK must read as ~60:80 (width:height ≈ 0.75), as wide as the right column allows.',
    'Labels may sit ABOVE each panel (outside art).',
    'FULL BLEED on every rectangle: pattern from Image 3 fills 100% edge-to-edge. No white margins inside panels.',
    '',
    'Image 2 GAD SPORT manufacturer logo is STRICTLY FORBIDDEN on every 2D rectangle.',
    'Ignore Image 2 while generating the 2D artwork.',
    'On 2D FRONT and BACK: NO club crest, NO text, NO logos — pattern/colors from Image 3 only.',
    '',
    'FRONT panel:',
    '- ONLY continuous full-bleed pattern/colors from Image 3.',
    '- FORBIDDEN on FRONT: any text/wordmark, club crest, GAD SPORT manufacturer logo, diamonds, placeholders.',
    '',
    'BACK panel:',
    '- ONLY continuous full-bleed pattern/colors from Image 3.',
    `- FORBIDDEN on BACK: texts ${back2dForbid}, club crest, GAD SPORT manufacturer logo, white reservations, blank patches.`,
    '',
    'SLEEVES (bottom row, side by side): full-bleed pattern only; vertical 25×55; no GAD SPORT manufacturer logo; no club crest; no graphics; no collar.',
    '',
    '==================================================',
    'FAIL CONDITIONS (INVALID RESULT)',
    '==================================================',
    'The result is INVALID if ANY of the following happens:',
    '- Left 3D column much wider than ~30% (2D squeezed under ~60%).',
    '- 3D mockup uses a mannequin/dummy instead of a real human athlete.',
    '- 3D side shows only ONE athlete / missing the BACK-view human figure.',
    '- 3D background is NOT Image 4 (locker room / stadium / invented scene).',
    `- 3D banner text is not exactly "${bannerLabel}".`,
    `- Any part of either athlete (head/hair/shoulders/kit) overlaps or covers the blue banner or "${bannerLabel}".`,
    '- Image 4 studio background appears on the 2D rectangles.',
    '- 3D collar does not match the requested collar style.',
    '- Shorts left leg missing GAD SPORT manufacturer logo near the knee.',
    showShortsNumber
      ? `- Shorts right leg missing player number "${number}" near the knee.`
      : '- Shorts right leg shows a player number when none was requested.',
    jerseyNumberFail,
    '- Shorts/legs show club crest, swooshes, invented icons, or extra marks.',
    '- Sleeves placed beside FRONT/BACK instead of in a bottom row under them.',
    '- FRONT/BACK panels look much taller/skinnier than 60:80 (width:height ≈ 0.75).',
    '- GAD SPORT manufacturer logo missing from 3D front (athlete RIGHT chest / viewer-left).',
    gadBackFail,
    '- White square/plate/halo behind the GAD SPORT manufacturer logo on the 3D back.',
    '- GAD SPORT manufacturer logo appears anywhere on the 2D artwork.',
    '- Club crest replaces the GAD SPORT manufacturer logo (or vice versa).',
    '- Diamonds/triangles/placeholders used instead of the GAD SPORT manufacturer logo on 3D.',
    '- Any text, club crest, or logo on FRONT/BACK 2D panels.',
    '- White reservation / blank patch on 2D FRONT or BACK.',
    '- Pattern interrupted on 2D panels.',
    '',
    'STUDIO BRIEF (must not override identity / branding / 2D layout rules above):',
    freePrompt || 'Apply mandatory 3D branding on human athlete; 2D FRONT/BACK pattern-only; sleeves pattern-only.',
    pattern ? `Pattern details: ${pattern}` : '',
    notes ? `Production notes: ${notes}` : '',
    `Style: ${styleHint}. Collar style (3D): ${collar}. Banner: "${bannerLabel}".`,
    ...colorModePromptLines(input.palette, input.colorMode, 'en'),
    '',
    'FINAL CHECK:',
    '1) Split ≈ 30% 3D | 70% 2D.',
    '2) 3D = TWO real humans side by side (FRONT left + BACK right) on Image 4 background.',
    `3) 3D banner reads exactly "${bannerLabel}" and is fully visible above BOTH athletes (no overlap).`,
    '4) 2D grid: FRONT|BACK on top, SLEEVE A|SLEEVE B below (side by side).',
    '5) FRONT/BACK ≈ 60:80 wide panels (not skinny columns).',
    '6) 3D jersey: club crest (viewer-right) + GAD SPORT manufacturer logo (viewer-left).',
    showShortsNumber
      ? `7) 3D shorts: GAD logo on LEFT leg + number "${number}" on RIGHT leg near the knee.`
      : '7) 3D shorts: GAD logo on LEFT leg near the knee; RIGHT leg pattern only.',
    backFinalCheck,
    `9) 3D collar matches ${collar}.`,
    '10) 2D FRONT/BACK: pattern/colors only — zero text, zero crest, zero logos.',
    '11) 2D sleeves: pattern only. Full-bleed. No collar drawings. No Image 4.',
  ]
    .filter(Boolean)
    .join('\n')
}

export function buildCatalogCompositeV2EnrichedPrompt(input: CatalogCompositeV2PromptInput): string {
  const visualPrompt = buildCatalogCompositeV2Prompt(input)
  const collar = normalizeCollarStyle(input.shirtModel)
  const bannerLabel = resolveCollarBannerLabel(input.shirtModel)
  const { quotedSequence, sequence } = resolveJerseyIdentity(input.clientBrief)
  const shortsNote = hasExplicitPlayerNumber(input.clientBrief)
    ? 'bermudas: logo GAD perna esquerda + numero perna direita'
    : 'bermudas: logo GAD perna esquerda (sem numero)'
  const typoNote = sequence.length
    ? `tipografia costas: ${quotedSequence}`
    : 'tipografia costas: nenhuma (nao inventar time/numero/jogador)'
  return [
    '[EstampaFlow - modo catalog_composite_v2]',
    'Layout: 30% mockup3D humano | 70% 2D. 2D grid: FRONT|BACK em cima, MANGA|MANGA embaixo.',
    `3D: dois humanos (frente+costas); fundo Image 4 "${bannerLabel}"; GAD peito + costas; ${shortsNote}; ${typoNote}; gola=${collar}. 2D frente/costas: SO padrao/cores.`,
    'Ordem: 1 mockup3d.jpeg | 2 logo.jpeg (GAD) | 3 referencia.jpeg (brasao) | 4 fundo.jpeg (por gola).',
    '',
    '--- Prompt visual enviado ao motor de imagem ---',
    visualPrompt,
  ].join('\n')
}
