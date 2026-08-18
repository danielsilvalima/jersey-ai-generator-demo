import { CLIENT_MOLD_CM } from '#lib/client_mold_layout'
import type { BrandPalette } from '#models/art_generation'
import { hasAccentColor, palettePromptLine, resolveAccentColor } from '#lib/brand_palette'
import type { ClientBrief } from '#lib/prompt_builder'
import { extractPlayerName, extractPlayerNumber } from '#lib/prompt_builder'


/**
 * MASTER IMAGE RULES
 *
 * Este bloco deve SEMPRE ser o PRIMEIRO texto enviado ao modelo.
 * Ele define o tipo da imagem antes de qualquer descrição artística.
 */
export function buildMasterImageRules(): string {
  return `
==============================================================================
MASTER IMAGE TYPE (ABSOLUTE HIGHEST PRIORITY)
==============================================================================

Read this section BEFORE any other instruction.

The output is a TEXTILE FACTORY PRODUCTION PRINT SHEET.

Imagine a CorelDRAW production file.

Imagine an Adobe Illustrator textile production layout.

Imagine a sublimation factory preparing artwork for cutting.

THIS IS NOT A PRODUCT IMAGE.

THIS IS NOT APPAREL.

THIS IS NOT CLOTHING.

THIS IS NOT A SHIRT.

THIS IS NOT A T-SHIRT.

THIS IS NOT A FOOTBALL JERSEY.

THIS IS NOT A GARMENT.

THIS IS NOT A MOCKUP.

THIS IS NOT A MANNEQUIN.

THIS IS NOT A PRODUCT RENDER.

THIS IS NOT A FASHION PRESENTATION.

THIS IS NOT AN E-COMMERCE IMAGE.

==============================================================================

OUTPUT LAYOUT

Create ONE black canvas (#000000).

Inside this canvas place EXACTLY FOUR independent WHITE print rectangles.

Never draw a fifth rectangle.

Never duplicate sleeve panels.

Exactly 4 rectangles total: A, B, C, D.

The rectangles themselves ARE the final printable artwork.

Do NOT draw a shirt inside the rectangles.

Do NOT place the rectangles over a shirt.

The rectangles completely replace the garment.

There is NO garment underneath the artwork.

The rectangles are NOT garment templates.

The rectangles are NOT cutting patterns.

The rectangles do NOT represent the shape of clothing.

Every rectangle is a simple geometric print canvas.

Only printable rectangles exist.

Rectangle A
60 × 78 cm

Rectangle B
60 × 78 cm

Rectangle C
53 × 24 cm

Rectangle D
53 × 24 cm

Rectangles are completely independent.

No panel may overlap another.

No artwork may leak outside its rectangle.

==============================================================================

THE RECTANGLES REPRESENT

Rectangle A
Front print artwork.

Rectangle B
Back print artwork.

Rectangle C
Left sleeve artwork.

Rectangle D
Right sleeve artwork.

These are PRINT PANELS.

NOT clothes.

==============================================================================

ABSOLUTELY FORBIDDEN

Do NOT draw:

shirt

football jersey

t-shirt

garment

clothing

torso

neck

collar

neck opening

shoulders

armholes

fabric

fabric texture

cloth simulation

folds

wrinkles

stitches

hem

person

human

mannequin

ghost mannequin

hanger

product render

catalog image

fashion photography

studio lighting

perspective

3D

mockup

silhouette of a shirt

outline of a shirt

==============================================================================

RECTANGLE APPEARANCE

Every panel is a PERFECT FLAT RECTANGLE.

Sharp 90° corners.

No perspective.

No rotation.

No shadows.

No depth.

No lighting.

No bevel.

No embossed effect.

Think of a PDF exported from CorelDRAW.

Think of a technical textile production sheet.

==============================================================================

PANEL ISOLATION

Artwork inside one rectangle MUST NEVER appear inside another rectangle.

Front artwork stays only in Rectangle A.

Back typography stays only in Rectangle B.

Sleeve artwork stays only in Rectangles C and D.

Never merge panels.

Never create one continuous artwork.

==============================================================================

SLEEVE RULES

Sleeves contain ONLY complementary decorative graphics.

Never copy the front artwork.

Never copy the reference artwork.

Never place the client illustration on sleeves.

Never place team name on sleeves.

Never place player number on sleeves.

Never place player name on sleeves.

CRITICAL — SLEEVE FULL BLEED (Rectangles C and D):

Each sleeve rectangle MUST be filled edge-to-edge with ONE continuous horizontal decorative strip.

Graphics MUST touch all four edges of the white sleeve rectangle (left, right, top, bottom).

Forbidden on sleeves:
• large empty white gaps in the middle
• tiny floating icons with huge margins
• disconnected vertical scraps on one side and a separate motif on the other
• sparse islands of ink with unused white between them

Required on sleeves:
• continuous sports pattern / bands / geometric flow across the FULL width
• same visual density from left edge to right edge
• left and right sleeves mirrored or harmonious, both fully filled

==============================================================================

PRINT SHOP LOGO

The print shop logo may appear:

• once on front chest

• once above back team name

The print shop logo MUST NEVER appear:

• left sleeve

• right sleeve

• sleeve graphics

• sleeve decorations

• sleeve patterns

• repeated branding

Sleeves contain ZERO logo pixels.

==============================================================================

IF THERE IS ANY CONFLICT

Ignore every instruction that would generate:

a shirt

a football jersey

a mockup

a mannequin

Always generate a textile production print sheet composed ONLY of four flat rectangles.

==============================================================================
`.trim()
}

// ---------------------------------------------------------------------------
// Dimensões físicas do molde GAD (mm) — base para regras milímetro a milímetro
// ---------------------------------------------------------------------------

export const JERSEY_PANEL_MM = {
  body: {
    w: CLIENT_MOLD_CM.front.w * 10,
    h: CLIENT_MOLD_CM.front.h * 10,
  },
  sleeve: {
    w: CLIENT_MOLD_CM.sleeve.w * 10,
    h: CLIENT_MOLD_CM.sleeve.h * 10,
  },
} as const

/**
 * Margens calibradas ao molde GAD (CorelDRAW).
 * 24% inset na frente — margem visível + arte menor no painel.
 * Painel 60×78 cm → ~144 mm laterais, ~187 mm topo/base.
 */
export const GAD_FRONT_ART_INSET_RATIO = 0.24
export const GAD_BACK_TYPO_HORIZONTAL_INSET_RATIO = 0.18

/** Arte da referência ocupa no máximo esta fração do painel (dentro do inset). */
export const GAD_FRONT_ART_MAX_COVER_RATIO = 0.38

/** Centro vertical da referência na frente (~altura do diafragma). */
export const GAD_FRONT_REFERENCE_CENTER_Y_RATIO = 0.46

/** Deslocamento global do bloco nas costas (logo + time + número + jogador) — pós-processo IA. */
export const GAD_BACK_TYPO_BLOCK_SHIFT_Y_RATIO = 0.06

/** Posições verticais do bloco tipográfico nas costas (sem logo da estamparia). */
export const GAD_BACK_TEAM_Y_RATIO = 0.28
export const GAD_BACK_NUMBER_Y_RATIO = 0.56
export const GAD_BACK_PLAYER_Y_RATIO = 0.86

/** Com logo da estamparia (overlay local acima do time). */
export const GAD_BACK_LOGO_RESERVE_TOP_RATIO = 0.14
export const GAD_BACK_WITH_LOGO_EXTRA_SHIFT = 0.09
export const GAD_BACK_TEAM_Y_WITH_LOGO = 0.4
export const GAD_BACK_NUMBER_Y_WITH_LOGO = 0.6
export const GAD_BACK_PLAYER_Y_WITH_LOGO = 0.88

/** Logo da estamparia — frente (peito; gabarito GAD). */
export const PRINT_SHOP_LOGO_FRONT_ANCHOR_X_RATIO = 0.22
export const PRINT_SHOP_LOGO_FRONT_ANCHOR_Y_RATIO = 0.26
export const PRINT_SHOP_LOGO_FRONT_MAX_WIDTH_RATIO = 0.12

/** Logo da estamparia — costas (sob gola; gabarito GAD y≈0.092). */
export const PRINT_SHOP_LOGO_BACK_ANCHOR_Y_RATIO = 0.092
export const PRINT_SHOP_LOGO_BACK_MAX_WIDTH_RATIO = 0.13

/** Zona segura tipográfica nas costas (recorte de manga no CorelDRAW). */
export const GAD_BACK_TYPO_SAFE_TOP_RATIO = 0.1
export const GAD_BACK_TYPO_SAFE_BOTTOM_RATIO = 0.1

/** Mangas — faixa decorativa e margens internas. */
export const GAD_SLEEVE_GRAPHIC_INSET_X_RATIO = 0.08
export const GAD_SLEEVE_GRAPHIC_INSET_Y_RATIO = 0.1
export const GAD_SLEEVE_CENTER_BAND_HEIGHT_RATIO = 0.2

/** Espaçamento vertical entre linhas nas costas (~1× altura do texto do time). */
export const GAD_BACK_TEAM_TEXT_HEIGHT_RATIO = 0.055
export const GAD_BACK_PLAYER_TEXT_HEIGHT_RATIO = 0.055
export const GAD_BACK_NUMBER_HEIGHT_MIN_RATIO = 0.35
export const GAD_BACK_NUMBER_HEIGHT_MAX_RATIO = 0.42

// ---------------------------------------------------------------------------
// Helpers mm
// ---------------------------------------------------------------------------

export function mmFromPanelRatio(ratio: number, panelMm: number): number {
  return Math.round(ratio * panelMm * 10) / 10
}

export function formatMm(mm: number): string {
  return `${mm.toFixed(1)}mm`
}

function mmRange(minRatio: number, maxRatio: number, panelMm: number): string {
  return `${formatMm(mmFromPanelRatio(minRatio, panelMm))}–${formatMm(mmFromPanelRatio(maxRatio, panelMm))}`
}

export type JerseyAiPromptOptions = {
  hasPrintShopLogo?: boolean
}

export type JerseyPanelPromptInput = {
  palette?: BrandPalette
  options?: JerseyAiPromptOptions
  userPrompt?: string
  brief?: ClientBrief
}

// ---------------------------------------------------------------------------
// Regras globais (folha inteira)
// ---------------------------------------------------------------------------

/** Molde de sublimação — nunca mockup/foto de camiseta. */
export function buildJerseyMoldNotGarmentRule(): string {
  return [
    'IMAGE TYPE (SECONDARY REINFORCEMENT):',

    'Generate a textile sublimation production sheet.',

    'Generate a factory print layout.',

    'Generate a CorelDRAW production board.',

    'Generate an Adobe Illustrator textile production layout.',

    'The image contains ONLY printable artwork.',

    'The image contains ONLY flat print panels.',

    'The rectangles ARE the printable artwork.',

    'The rectangles are NOT garments.',

    'The rectangles are NOT clothing templates.',

    'The rectangles are NOT mockups.',

    'The rectangles are NOT product renders.',

    'The rectangles do NOT represent shirt shapes.',

    'There is NO garment underneath.',

    'There is NO football jersey.',

    'There is NO t-shirt.',

    'There is NO apparel.',

    'There is NO clothing.',

    'There is NO mannequin.',

    'There is NO human.',

    'There is NO torso.',

    'There is NO neck.',

    'There is NO collar.',

    'There are NO shoulders.',

    'There are NO armholes.',

    'There are NO sleeves attached.',

    'There is NO fabric simulation.',

    'There are NO folds.',

    'There are NO wrinkles.',

    'There are NO seams.',

    'There are NO hems.',

    'There is NO perspective.',

    'There are NO shadows.',

    'There is NO lighting effect.',

    'There is NO 3D rendering.',

    'Think of a technical PDF exported from CorelDRAW.',

    'Think of a textile factory production file.',

    'Think of printable vector artwork.',

    'Never generate a fashion presentation.',

    'Never generate an ecommerce product image.',

    'Never generate a sports uniform presentation.',

    'Only isolated flat print rectangles ready for sublimation production.',
  ].join(' ')
}

export function buildOutputFormatAbsolutePriorityRule(): string {
  return [
    'OUTPUT FORMAT (ABSOLUTE PRIORITY):',

    'Generate ONE textile factory production print sheet.',

    'The final image is a technical sublimation layout.',

    'The canvas contains EXACTLY four independent flat print rectangles.',

    'The rectangles themselves are the printable artwork.',

    'There is NO garment behind the rectangles.',

    'There is NO clothing representation.',

    'There is NO shirt.',

    'There is NO football jersey.',

    'There is NO mannequin.',

    'There is NO mockup.',

    'There is NO product presentation.',

    'There is NO fashion photography.',

    'There is NO perspective.',

    'There is NO 3D rendering.',

    'Think of a CorelDRAW production file.',

    'Think of an Adobe Illustrator textile layout.',

    'Think of a factory print sheet prepared for sublimation cutting.',

    'Never reinterpret the rectangles as clothing pieces.',

    'Never transform the rectangles into garment silhouettes.',

    'Only four isolated printable rectangles must exist.',
  ].join(' ')
}

/** Evita que a IA pinte rótulos de layout dentro dos painéis (ex.: LEFT SLEEVE). */
export function buildNoPanelCaptionTextRule(): string {
  return [
    'NO PANEL CAPTIONS (ABSOLUTE PRIORITY):',

    'The production sheet must NOT contain layout labels.',

    'Do NOT print technical annotations inside any rectangle.',

    'Do NOT identify the panels with text.',

    'Forbidden words:',

    '• FRONT',

    '• BACK',

    '• LEFT SLEEVE',

    '• RIGHT SLEEVE',

    '• FRONT PANEL',

    '• BACK PANEL',

    '• SLEEVE',

    '• LEFT',

    '• RIGHT',

    '• FRENTE',

    '• COSTA',

    '• COSTAS',

    '• MANGA',

    '• MANGA ESQUERDA',

    '• MANGA DIREITA',

    '• PAINEL',

    '• PANEL',

    '• BODY',

    '• PRINT AREA',

    '• CUT LINE',

    '• TEMPLATE',

    '• MOCKUP',

    'Do NOT generate arrows.',

    'Do NOT generate dimension lines.',

    'Do NOT generate guides.',

    'Do NOT generate registration marks.',

    'Do NOT generate production notes.',

    'Do NOT generate measurement labels.',

    'Only intentional design typography is allowed.',

    'Allowed typography:',

    '• Team name.',

    '• Player number.',

    '• Player name.',

    'Any decorative text explicitly requested by the client.',

    'Sleeve panels should contain graphics only.',

    'Never place sleeve side labels.',

    'Never write LEFT SLEEVE or RIGHT SLEEVE anywhere in the artwork.',
  ].join(' ')
}

export function buildPrintShopLogoRestrictionsRule(): string {
  return [
    'PRINT SHOP LOGO RESTRICTIONS (second attached image):',

    'The print shop logo may appear ONLY ONE TIME on the FRONT panel.',
    'The print shop logo may appear ONLY ONE TIME on the BACK panel.',

    'Allowed positions:',
    '• Front panel: wearer RIGHT chest only.',
    '• Back panel: centered above the team name only.',

    'ABSOLUTELY FORBIDDEN:',
    '• Left sleeve.',
    '• Right sleeve.',
    '• Sleeve artwork.',
    '• Sleeve decorations.',
    '• Sleeve stripes.',
    '• Sleeve graphics.',
    '• Sleeve patterns.',
    '• Front central artwork.',
    '• Back number.',
    '• Back player name.',
    '• Back team name.',
    '• Any repeated branding.',
    '• More than one logo per panel.',

    'Sleeve panels contain ZERO logo pixels.',

    'Never duplicate the print shop logo.',

    'If the second attached image is not provided, generate NO print shop logo.',

    'The logo must always remain small and secondary to the artwork.',
  ].join(' ')
}

export function buildSleeveArtworkOriginalComplementaryRule(): string {
  return [
    'SLEEVE ARTWORK RULES (ABSOLUTE PRIORITY):',

    'Both sleeve panels are independent decorative print panels.',

    'Sleeve artwork must be original.',

    'Sleeves must visually complement the front artwork.',

    'Sleeves must NEVER duplicate the front artwork.',

    'Sleeves must NEVER duplicate the back typography.',

    'Allowed sleeve content:',

    '• geometric graphics',

    '• sports patterns',

    '• stripes',

    '• abstract shapes',

    '• decorative lines',

    '• small sports icons',

    '• complementary visual elements',

    'Forbidden sleeve content:',

    '• client reference artwork',

    '• entire front illustration',

    '• copied front composition',

    '• team name',

    '• player name',

    '• player number',

    '• print shop logo',

    '• sponsor logos',

    '• club crest copied from the front',

    '• mascots copied from the front',

    '• typography',

    '• captions',

    '• FRONT',

    '• BACK',

    '• LEFT SLEEVE',

    '• RIGHT SLEEVE',

    '• MANGA ESQUERDA',

    '• MANGA DIREITA',

    'Sleeves must not become miniature versions of the front panel.',

    'FULL BLEED: sleeve ink must occupy the entire white rectangle edge-to-edge.',

    'ONE continuous horizontal strip per sleeve — no split islands, no center void.',

    'Graphics must touch left, right, top and bottom edges of the sleeve rectangle.',

    'Do not leave large empty areas.',

    'Do not extend sleeve graphics outside the rectangle.',

    'The left and right sleeves should be mirrored or visually harmonious.',

    'They should belong to the same visual language.',

    'Never introduce unrelated artwork.',

    'Never invent additional branding.',

    'Never place any logo on sleeves.',
  ].join(' ')
}

/** Compact full-bleed sleeve rule for short IA-only prompts. */
export function buildSleeveFullBleedRule(): string {
  return [
    'SLEEVES (53×24 cm each, both left and right):',
    'Fill EACH sleeve white rectangle EDGE-TO-EDGE with ONE continuous horizontal decorative strip.',
    'Ink must touch all four edges. Same visual language as the front, but NEVER copy the front art.',
    'Forbidden: empty center gaps, floating scraps, tiny motifs with huge white margins, typography, logos, numbers, names.',
    'Left and right sleeves must both be fully filled and visually harmonious (mirror or matching bands).',
  ].join(' ')
}

/** Reforço final — repetido no fim do prompt para reduzir desvio para mockup 3D. */
export function buildAntiMannequinReinforcement(): string {
  return [

    'FINAL ABSOLUTE REMINDER:',

    'Generate ONLY a textile sublimation production sheet.',

    'Generate ONLY four independent printable rectangles.',

    'The rectangles ARE the final printable artwork.',

    'There is NO garment behind the rectangles.',

    'There is NO shirt.',

    'There is NO football jersey.',

    'There is NO t-shirt.',

    'There is NO clothing.',

    'There is NO apparel.',

    'There is NO mannequin.',

    'There is NO person.',

    'There is NO torso.',

    'There is NO neck.',

    'There is NO collar.',

    'There are NO shoulders.',

    'There are NO armholes.',

    'There is NO fabric.',

    'There are NO folds.',

    'There are NO wrinkles.',

    'There are NO seams.',

    'There is NO lighting.',

    'There are NO shadows.',

    'There is NO perspective.',

    'There is NO 3D rendering.',

    'Every panel is a perfectly flat rectangle.',

    'Artwork must stay completely inside its own rectangle.',

    'Panels never overlap.',

    'Panels never merge.',

    'Panels never share artwork.',

    'The back panel contains typography only.',

    'Sleeves contain only complementary decorative graphics.',

    'Never place the print shop logo on sleeves.',

    buildNoPanelCaptionTextRule(),

    buildPrintShopLogoRestrictionsRule(),

    buildSleeveArtworkOriginalComplementaryRule(),

    'If any instruction conflicts with these rules, ALWAYS keep the production sheet with four flat print rectangles.',

  ].join('\n')
}

/** Anexa reforço anti-manequim ao prompt visual de matriz esportiva. */
export function finalizeSportsMatrizPrompt(prompt: string): string {
  const trimmed = prompt.trim()

  return [
    // 1. Define absolutamente o tipo da imagem.
    buildMasterImageRules(),

    // 2. Reforço do tipo da imagem.
    buildJerseyMoldNotGarmentRule(),

    // 3. Regras técnicas da folha.
    buildAiFlatSheetTechnicalConstraints(),

    // 4. Regras globais complementares.
    buildNoPanelCaptionTextRule(),

    buildPrintShopLogoRestrictionsRule(),

    buildSleeveArtworkOriginalComplementaryRule(),

    // 5. Prompt específico do cliente.
    trimmed,

    // 6. Reforço final para evitar que o modelo "mude de ideia".
    buildAntiMannequinReinforcement(),
  ].join('\n\n')
}

/*function buildAbsoluteImageTypeRule(): string {
  return `
ABSOLUTE IMAGE TYPE (HIGHEST PRIORITY)

Generate a textile production print sheet.

Imagine a CorelDRAW factory export.

Imagine an Adobe Illustrator print layout.

This is NOT apparel.

This is NOT clothing.

This is NOT a football jersey.

This is NOT a t-shirt.

This is NOT a garment.

This is NOT a product render.

This is NOT a mockup.

This is NOT a mannequin.

The canvas contains ONLY independent print rectangles.

Exactly FOUR rectangles.

Rectangle 1 = front.

Rectangle 2 = back.

Rectangle 3 = left sleeve.

Rectangle 4 = right sleeve.

There is NO shirt.

There is NO torso.

There is NO neck.

There are NO shoulders.

There is NO collar.

There is NO sleeve attached.

There is NO human.

There is NO mannequin.

The output must look exactly like a textile factory print layout.

NOT a fashion presentation.

NOT a clothing product.

NOT an ecommerce image.

NOT a sports jersey.

NOT apparel.

Only production artwork.
`
}*/

/** Proíbe mockup/manequim e vazamento entre painéis (causa arte nas costas no rodapé). */
/** Regras técnicas complementares ao buildMasterImageRules().
 * NÃO redefine o tipo da imagem, apenas reforça o comportamento.
 */
export function buildAiFlatSheetTechnicalConstraints(): string {
  return [
    'TECHNICAL PRINT SHEET RULES:',

    'Generate exactly ONE textile sublimation production sheet.',

    'The sheet contains EXACTLY four isolated flat print rectangles.',

    'Rectangle A = Front.',
    'Rectangle B = Back.',
    'Rectangle C = Left sleeve.',
    'Rectangle D = Right sleeve.',

    '',

    'PANEL ISOLATION:',

    'Each rectangle is an independent printable area.',

    'Artwork must remain completely inside its own rectangle.',

    'Panels never overlap.',

    'Panels never merge.',

    'Panels never share graphics.',

    'No artwork may continue from one rectangle into another.',

    '',

    'FRONT PANEL:',

    'Contains only the main client artwork.',

    'May contain one small print shop logo on the chest.',

    'Never contains team name, player name or player number.',

    '',

    'BACK PANEL:',

    'Contains typography only.',

    'Allowed:',
    '• Team name.',
    '• Player number.',
    '• Player name.',
    '• One optional print shop logo above the team name.',

    'Never contains the client illustration.',

    '',

    'SLEEVE PANELS:',

    'Contain only complementary decorative graphics.',

    'Fill each sleeve rectangle EDGE-TO-EDGE with ONE continuous horizontal strip.',

    'Never leave empty center gaps or floating scraps.',

    'Never contain typography.',

    'Never contain logos.',

    'Never copy the front artwork.',

    '',

    'PANEL APPEARANCE:',

    'Perfect flat rectangles.',

    'Sharp 90° corners.',

    'No perspective.',

    'No shadows.',

    'No lighting.',

    'No fabric texture.',

    'No garment outline.',

    'No shirt silhouette.',

    '',

    buildNoPanelCaptionTextRule(),

    '',

    buildPrintShopLogoRestrictionsRule(),

    '',

    buildSleeveArtworkOriginalComplementaryRule(),
  ].join('\n')
}

/** Regra de cores para todos os painéis — primária = fundo, secundária = tinta/gráfico. */
export function buildAiJerseyPaletteColorRules(
  palette: BrandPalette
): string {
  const { primaria: primary, secundaria: secondary } = palette

  const lines = [
    'MANDATORY COLOR RULES (ABSOLUTE PRIORITY):',

    `PRIMARY COLOR: ${primary}.`,
    `SECONDARY COLOR: ${secondary}.`,

    '',

    'BACKGROUND RULE:',

    `All four panels must use PRIMARY ${primary} as the full background.`,

    'Visible margins must always remain the primary color.',

    '',

    'FRONT PANEL:',

    `• Main artwork in SECONDARY ${secondary}.`,
    `• Decorative graphics in SECONDARY ${secondary}.`,

    '',

    'BACK PANEL:',

    `• Team name in SECONDARY ${secondary}.`,
    `• Player number in SECONDARY ${secondary}.`,
    `• Player name in SECONDARY ${secondary}.`,

    '',

    'SLEEVE PANELS:',

    `• Complementary graphics in SECONDARY ${secondary}.`,

    '',

    palettePromptLine(palette, 'en') + '.',
  ]

  if (hasAccentColor(palette)) {
    lines.push(
      '',
      `ACCENT COLOR: ${resolveAccentColor(palette)}.`,
      'Use only as small highlights.',
      'Never replace the primary background.',
      'Never become the dominant color.',
      'Never replace the secondary typography.'
    )
  }

  lines.push(
    '',
    'ABSOLUTELY FORBIDDEN:',

    `• Background filled with SECONDARY ${secondary}.`,

    '• Different background colors between panels.',

    '• Random colors outside the defined palette.',

    '• Inverted typography colors.',

    '• White typography over a secondary background unless white is the defined secondary color.'
  )

  return lines.join('\n')
}

// ---------------------------------------------------------------------------
// FRENTE — painel 600×780 mm
// ---------------------------------------------------------------------------

/** @deprecated use buildFrentePanelPrompt */
export function gadFrontArtSafeZoneDescription(): string {
  return buildFrenteReferenceSafeZoneMmSpec()
}

function buildFrenteReferenceSafeZoneMmSpec(): string {
  const { w, h } = JERSEY_PANEL_MM.body

  const insetX = mmFromPanelRatio(GAD_FRONT_ART_INSET_RATIO, w)
  const insetY = mmFromPanelRatio(GAD_FRONT_ART_INSET_RATIO, h)

  const safeWidth = w - insetX * 2
  const safeHeight = h - insetY * 2

  const preferredArtworkWidth = mmFromPanelRatio(
    GAD_FRONT_ART_MAX_COVER_RATIO,
    w
  )

  const preferredArtworkHeight = mmFromPanelRatio(
    GAD_FRONT_ART_MAX_COVER_RATIO,
    h
  )

  return [
    'CLIENT REFERENCE ARTWORK SAFE ZONE:',

    `Front panel size: ${formatMm(w)} × ${formatMm(h)}.`,

    '',

    'REFERENCE SCALE (ABSOLUTE PRIORITY):',

    'Reduce the attached client reference artwork before positioning it.',

    'The artwork must appear intentionally smaller than the printable rectangle.',

    'The artwork must NEVER fill the front panel.',

    'The artwork must NEVER fill the safe area.',

    'The safe area defines only the maximum allowed region, not the target size.',

    'Smaller artwork is always preferred over oversized artwork.',

    'Large visible PRIMARY background margins are mandatory.',

    'Leave generous empty background on all four sides of the artwork.',

    'The front panel must look spacious, clean and production-ready.',

    '',

    `Safe area starts ${formatMm(insetX)} from the left edge and ${formatMm(insetY)} from the top edge.`,

    `Safe area size: ${formatMm(safeWidth)} × ${formatMm(safeHeight)}.`,

    '',

    `Preferred maximum artwork size: ${formatMm(preferredArtworkWidth)} × ${formatMm(preferredArtworkHeight)}.`,

    'The preferred size is intentionally much smaller than the available safe area.',

    'Do not increase the artwork to occupy unused space.',

    '',

    `Artwork center: approximately ${formatMm(
      mmFromPanelRatio(GAD_FRONT_REFERENCE_CENTER_Y_RATIO, h)
    )} from the top edge.`,

    '',

    'Keep the artwork perfectly centered.',

    `Minimum visible margins: ${formatMm(insetX)} on the left/right and ${formatMm(insetY)} on the top/bottom.`,

    'Visible empty margins are required for textile cutting and sewing.',

    'The illustration should occupy only a compact central area.',

    'The artwork must never dominate the rectangle.',

    'Do not crop the artwork.',

    'Do not bleed outside the panel.',

    'Do not touch any border.',

    'Do not enlarge the artwork beyond the preferred maximum size.',

    'If uncertain, choose a smaller artwork rather than a larger one.',

    'Preserve generous background around the illustration.',
  ].join('\n')
}

function buildFrentePrintShopLogoMmSpec(): string {
  const { w, h } = JERSEY_PANEL_MM.body

  const anchorX = formatMm(
    mmFromPanelRatio(PRINT_SHOP_LOGO_FRONT_ANCHOR_X_RATIO, w)
  )

  const anchorY = formatMm(
    mmFromPanelRatio(PRINT_SHOP_LOGO_FRONT_ANCHOR_Y_RATIO, h)
  )

  const maxWidth = formatMm(
    mmFromPanelRatio(PRINT_SHOP_LOGO_FRONT_MAX_WIDTH_RATIO, w)
  )

  const artworkCenterY = formatMm(
    mmFromPanelRatio(GAD_FRONT_REFERENCE_CENTER_Y_RATIO, h)
  )

  const minClearance = formatMm(
    mmFromPanelRatio(0.12, h)
  )

  return [
    'PRINT SHOP LOGO SPECIFICATION (SECOND ATTACHED IMAGE):',

    'Reproduce the provided logo exactly.',

    'Do not redesign, recreate or simplify the logo.',

    'Use only one logo on the front panel.',

    `Logo anchor: ${anchorX} from the left edge and ${anchorY} from the top edge.`,

    'Position: wearer RIGHT chest (viewer LEFT).',

    `Maximum logo width: ${maxWidth}.`,

    'Keep the original proportions.',

    'The logo must remain completely inside the front rectangle.',

    'The logo must not touch any border.',

    'The logo must not overlap the client artwork.',

    'The logo must not overlap decorative graphics.',

    'The logo must remain visually secondary.',

    'The client artwork is always the dominant front element.',

    `Client artwork center: approximately ${artworkCenterY} from the top edge.`,

    `Maintain at least ${minClearance} of vertical clearance between the logo and the client artwork.`,

    'Leave clear empty space around the logo.',

    'Never repeat the logo.',

    'Never place the logo anywhere else on the front panel.',

    '',

    buildPrintShopLogoRestrictionsRule(),
  ].join('\n')
}

/**
 * FRENTE — molde 600×780 mm.
 * Composição: fundo primário + referência do cliente + logo da estamparia (opcional).
 */
export function buildFrentePanelPrompt(
  input: JerseyPanelPromptInput = {}
): string {
  const { palette, options } = input

  const primary = palette?.primaria ?? 'primary'
  const secondary = palette?.secundaria ?? 'secondary'

  const { w, h } = JERSEY_PANEL_MM.body

  const lines = [
    '=== FRONT BODY PANEL ===',

    `Panel size: ${formatMm(w)} × ${formatMm(h)}.`,

    `Background: solid PRIMARY ${primary} filling the entire rectangle.`,

    '',

    'MAIN COMPOSITION (ABSOLUTE PRIORITY):',

    'The attached image is a CONTENT REFERENCE ONLY.',

    'Ignore the original composition of the attached image.',

    'Ignore the original margins of the attached image.',

    'Ignore the original placement of the attached image.',

    'Ignore the original visual scale of the attached image.',

    'Ignore any existing whitespace around the artwork.',

    'Extract ONLY the main illustration from the attached image.',

    'Do NOT reproduce the attached image as a whole.',

    'Do NOT preserve the original layout.',

    'Create a NEW composition for the front panel.',

    'Uniformly scale the extracted illustration DOWN before placing it.',

    'The illustration should occupy approximately 30% to 35% of the front panel area.',

    'Large empty PRIMARY background margins are mandatory.',

    'The illustration must appear intentionally small.',

    'The illustration must remain centered.',

    'Do NOT enlarge the illustration to fill available space.',

    'Empty space is intentional and must remain empty.',

    'The illustration must never touch any border.',

    'The illustration must never fill the safe area.',

    'The safe area is only a positioning limit.',

    'The safe area is NOT the target artwork size.',

    'If uncertain, always choose a smaller illustration.',

    '',

    'Allowed content:',

    `• PRIMARY ${primary} background.`,
    `• Client illustration in SECONDARY ${secondary}.`,
    '• Complementary decorative graphics.',

    options?.hasPrintShopLogo
      ? '• One small print shop logo on the wearer right chest.'
      : '• No print shop logo.',

    '',

    buildFrenteReferenceSafeZoneMmSpec(),
  ]

  if (options?.hasPrintShopLogo) {
    lines.push(
      '',
      buildFrentePrintShopLogoMmSpec()
    )
  }

  lines.push(
    '',

    'COLOR MAPPING:',

    `Background = PRIMARY ${primary}.`,
    `Illustration = SECONDARY ${secondary}.`,
    'Accent color only for small highlights when available.',

    '',

    'FINAL FRONT PANEL REMINDER (ABSOLUTE PRIORITY):',

    'The attached image is NOT a layout reference.',

    'The attached image is NOT a scale reference.',

    'The attached image is NOT a positioning reference.',

    'Use ONLY the illustration contained inside the attached image.',

    'Discard the original composition completely.',

    'Generate a brand new centered composition.',

    'The illustration must occupy only about one third of the panel.',

    'Preserve generous empty background around the illustration.',

    'Never maximize the illustration.',

    'Never reproduce the attached image at its original visual size.',

    'The final panel must look spacious and ready for textile production.'
  )

  return lines.join('\n')
}

// ---------------------------------------------------------------------------
// COSTA — painel 600×780 mm
// ---------------------------------------------------------------------------

function buildCostaTypographyMmSpec(
  hasLogo: boolean,
  club: string,
  number: string,
  playerName: string,
  secondary: string
): string {
  const { w, h } = JERSEY_PANEL_MM.body

  const columnInset = mmFromPanelRatio(
    GAD_BACK_TYPO_HORIZONTAL_INSET_RATIO,
    w
  )

  const columnWidth = w - columnInset * 2

  const safeTop = mmFromPanelRatio(
    GAD_BACK_TYPO_SAFE_TOP_RATIO,
    h
  )

  const safeBottom = mmFromPanelRatio(
    GAD_BACK_TYPO_SAFE_BOTTOM_RATIO,
    h
  )

  const ratios = hasLogo
    ? {
      team: GAD_BACK_TEAM_Y_WITH_LOGO,
      number: GAD_BACK_NUMBER_Y_WITH_LOGO,
      player: GAD_BACK_PLAYER_Y_WITH_LOGO,
    }
    : {
      team: GAD_BACK_TEAM_Y_RATIO,
      number: GAD_BACK_NUMBER_Y_RATIO,
      player: GAD_BACK_PLAYER_Y_RATIO,
    }

  const teamY = formatMm(mmFromPanelRatio(ratios.team, h))
  const numberY = formatMm(mmFromPanelRatio(ratios.number, h))
  const playerY = formatMm(mmFromPanelRatio(ratios.player, h))

  const teamHeight = formatMm(
    mmFromPanelRatio(GAD_BACK_TEAM_TEXT_HEIGHT_RATIO, h)
  )

  const playerHeight = formatMm(
    mmFromPanelRatio(GAD_BACK_PLAYER_TEXT_HEIGHT_RATIO, h)
  )

  const numberHeight = mmRange(
    GAD_BACK_NUMBER_HEIGHT_MIN_RATIO,
    GAD_BACK_NUMBER_HEIGHT_MAX_RATIO,
    h
  )

  const teamLabel = club ? `Team name "${club}"` : ''
  const numberLabel = number ? `Player number "${number}"` : ''
  const playerLabel = playerName ? `Player name "${playerName}"` : ''

  const hierarchy = number
    ? [
        'VISUAL HIERARCHY:',
        'Player number is the dominant element.',
        club ? 'Team name is secondary.' : '',
        playerName ? 'Player name is tertiary.' : '',
      ]
    : club || playerName
      ? [
          'VISUAL HIERARCHY:',
          'Print ONLY the provided names.',
          'Do not invent a player number.',
        ]
      : [
          'TYPOGRAPHY:',
          'No team name, player number, or player name was provided.',
          'Do not invent placeholder text such as TIME, 10, or NOME.',
        ]

  const placementLines = [
    teamLabel
      ? `${teamLabel} positioned around ${teamY}, height approximately ${teamHeight}, color ${secondary}.`
      : '',
    numberLabel
      ? `${numberLabel} centered around ${numberY}, height ${numberHeight}, color ${secondary}.`
      : '',
    playerLabel
      ? `${playerLabel} positioned around ${playerY}, height approximately ${playerHeight}, color ${secondary}.`
      : '',
  ].filter(Boolean)

  return [
    'BACK TYPOGRAPHY LAYOUT:',

    `Safe typography column begins ${formatMm(columnInset)} from the left edge.`,
    `Safe column width: ${formatMm(columnWidth)}.`,
    `Vertical safe area: ${formatMm(safeTop)} to ${formatMm(
      h - safeBottom
    )} from the top.`,

    '',

    'All typography must be perfectly center aligned.',
    'Every text element shares the same vertical center axis.',
    'The typography forms one centered vertical column.',
    'ABSOLUTE: team name, player number and player name use a STRAIGHT HORIZONTAL baseline — never curved, arched, circular or bent text.',

    '',

    ...hierarchy.filter(Boolean),

    '',

    'No illustration.',
    'No decorative graphics.',
    'No sleeve graphics.',
    'No background ornaments.',
    'No footer artwork.',

    '',

    hasLogo
      ? club
        ? `Print shop logo centered above the team name at approximately ${formatMm(
          mmFromPanelRatio(PRINT_SHOP_LOGO_BACK_ANCHOR_Y_RATIO, h)
        )}.`
        : `Print shop logo centered on the upper back at approximately ${formatMm(
          mmFromPanelRatio(PRINT_SHOP_LOGO_BACK_ANCHOR_Y_RATIO, h)
        )}.`
      : 'No print shop logo.',

    '',

    ...placementLines,

    '',

    'Maintain generous spacing between all text elements.',
    'Never overlap text.',
    'Never allow text to touch panel borders.',
    'Keep every text element inside the safe column.',
    'The back panel must remain clean, minimal and typography-only.',
  ].join('\n')
}

/**
 * COSTA — molde 600×780 mm.
 * Composição: fundo primário + tipografia (time, número, jogador) + logo estamparia opcional acima do time.
 */
export function buildCostaPanelPrompt(
  input: JerseyPanelPromptInput = {}
): string {
  const { palette, options, userPrompt = '', brief } = input

  const hasLogo = options?.hasPrintShopLogo === true

  const primary = palette?.primaria ?? 'primary'
  const secondary = palette?.secundaria ?? 'secondary'

  const club = brief?.clubName?.trim()?.toUpperCase() ?? ''
  const number = extractPlayerNumber(userPrompt, brief)
  const playerName =
    extractPlayerName(userPrompt, brief)?.trim()?.toUpperCase() ?? ''

  const { w, h } = JERSEY_PANEL_MM.body

  return [
    '=== BACK BODY PANEL ===',

    `Panel size: ${formatMm(w)} × ${formatMm(h)}.`,

    `Background: solid PRIMARY ${primary} filling the entire rectangle.`,

    '',

    'This panel contains ONLY centered typography.',

    'Typography forms one centered vertical column.',

    number
      ? 'Player number is the dominant element.'
      : 'Do not invent a player number if none was provided.',

    hasLogo
      ? 'One print shop logo may appear above the team name.'
      : 'No print shop logo.',

    '',

    buildCostaTypographyMmSpec(
      hasLogo,
      club,
      number,
      playerName,
      secondary
    ),

    '',

    `Background = PRIMARY ${primary}.`,

    `All typography = SECONDARY ${secondary}.`,
  ].join('\n')
}

// ---------------------------------------------------------------------------
// MANGA ESQUERDA — painel 530×240 mm (faixa superior direita na folha 2×2)
// ---------------------------------------------------------------------------

function buildSleeveGraphicMmSpec(side: 'left' | 'right'): string {
  const { w, h } = JERSEY_PANEL_MM.sleeve

  const harmonyInstruction =
    side === 'left'
      ? 'Set the visual language for both sleeves. The right sleeve should mirror or harmonize with this panel and also fill edge-to-edge.'
      : 'Mirror or harmonize with the left sleeve using the same decorative language; fill this rectangle edge-to-edge as well.'

  return [
    'SLEEVE FULL-BLEED LAYOUT:',

    `Panel size: ${formatMm(w)} × ${formatMm(h)} — treat as a continuous horizontal print strip.`,

    'Draw ONE continuous decorative pattern that spans the FULL width and FULL height.',

    'Ink must reach the left edge, right edge, top edge and bottom edge of the white rectangle.',

    'Do NOT leave a white margin frame inside the sleeve panel.',

    'Do NOT leave a large empty gap in the center.',

    'Do NOT place disconnected vertical scraps on one side and a separate motif on the other.',

    'Prefer repeating bands, geometric grids, flame/wave flows, or sports patterns that read as a single strip.',

    harmonyInstruction,

    'Keep every decorative element inside this rectangle only (no bleed into other panels).',
  ].join('\n')
}

/**
 * MANGA ESQUERDA — molde 530×240 mm (top-right strip on production sheet).
 */
export function buildMangaEsquerdaPanelPrompt(
  input: JerseyPanelPromptInput = {}
): string {
  const { palette } = input

  const primary = palette?.primaria ?? 'primary'
  const secondary = palette?.secundaria ?? 'secondary'

  const { w, h } = JERSEY_PANEL_MM.sleeve

  return [
    '=== LEFT SLEEVE PANEL (wearer left arm) ===',

    `Panel size: ${formatMm(w)} × ${formatMm(h)}.`,

    `Background: solid PRIMARY ${primary} covering the entire rectangle.`,

    '',

    'PURPOSE:',

    'Create original complementary sleeve graphics.',

    'The sleeve must visually match the front panel without copying it.',

    '',

    'ALLOWED CONTENT:',

    `• PRIMARY ${primary} background.`,
    `• Complementary graphics in SECONDARY ${secondary}.`,
    '• Geometric shapes.',
    '• Sports-inspired patterns.',
    '• Decorative horizontal bands.',
    '• Accent color highlights when available.',

    '',

    'FORBIDDEN CONTENT:',

    '• Client reference artwork.',
    '• Print shop logo.',
    '• Team name.',
    '• Player number.',
    '• Player name.',
    '• Sponsor logos.',
    '• Typography.',
    '• Garment silhouette.',
    '• Fabric effects.',
    '• 3D shading.',

    '',

    buildSleeveGraphicMmSpec('left'),

    '',

    buildNoPanelCaptionTextRule(),

    '',

    buildPrintShopLogoRestrictionsRule(),

    '',

    buildSleeveArtworkOriginalComplementaryRule(),

    '',

    `Fill the complete ${formatMm(w)} × ${formatMm(h)} printable rectangle EDGE-TO-EDGE.`,

    'Continuous horizontal strip only — no empty center, no floating scraps.',
  ].join('\n')
}

// ---------------------------------------------------------------------------
// MANGA DIREITA — painel 530×240 mm (faixa inferior central na folha 2×2)
// ---------------------------------------------------------------------------

/**
 * MANGA DIREITA — molde 530×240 mm (bottom-center strip on production sheet).
 */
export function buildMangaDireitaPanelPrompt(
  input: JerseyPanelPromptInput = {}
): string {
  const { palette } = input

  const primary = palette?.primaria ?? 'primary'
  const secondary = palette?.secundaria ?? 'secondary'

  const { w, h } = JERSEY_PANEL_MM.sleeve

  return [
    '=== RIGHT SLEEVE PANEL (wearer right arm) ===',

    `Panel size: ${formatMm(w)} × ${formatMm(h)}.`,

    `Background: solid PRIMARY ${primary} covering the entire rectangle.`,

    '',

    'PURPOSE:',

    'Create original complementary sleeve graphics.',

    'The sleeve must visually harmonize with the left sleeve while remaining an independent printable panel.',

    '',

    'ALLOWED CONTENT:',

    `• PRIMARY ${primary} background.`,
    `• Complementary graphics in SECONDARY ${secondary}.`,
    '• Geometric shapes.',
    '• Sports-inspired patterns.',
    '• Decorative horizontal bands.',
    '• Accent color highlights when available.',

    '',

    'FORBIDDEN CONTENT:',

    '• Client reference artwork.',
    '• Print shop logo.',
    '• Team name.',
    '• Player number.',
    '• Player name.',
    '• Sponsor logos.',
    '• Typography.',
    '• Garment silhouette.',
    '• Fabric effects.',
    '• 3D shading.',

    '',

    buildSleeveGraphicMmSpec('right'),

    '',

    buildNoPanelCaptionTextRule(),

    '',

    buildPrintShopLogoRestrictionsRule(),

    '',

    buildSleeveArtworkOriginalComplementaryRule(),

    '',

    `Fill the complete ${formatMm(w)} × ${formatMm(h)} printable rectangle EDGE-TO-EDGE.`,

    'Continuous horizontal strip only — no empty center, no floating scraps.',
  ].join('\n')
}

// ---------------------------------------------------------------------------
// Agregadores + aliases legados
// ---------------------------------------------------------------------------

export type JerseyAllPanelsPrompt = {
  frente: string
  costa: string
  mangaEsquerda: string
  mangaDireita: string
  combined: string
}

/** Retorna os 4 prompts de painel + versão concatenada para o motor de imagem. */
export function buildAllJerseyPanelPrompts(
  input: JerseyPanelPromptInput = {}
): JerseyAllPanelsPrompt {
  const panels = {
    frente: buildFrentePanelPrompt(input),
    costa: buildCostaPanelPrompt(input),
    mangaEsquerda: buildMangaEsquerdaPanelPrompt(input),
    mangaDireita: buildMangaDireitaPanelPrompt(input),
  }

  return {
    ...panels,
    combined: Object.values(panels).join('\n\n'),
  }
}

/** @deprecated alias — use buildFrentePanelPrompt */
/** @deprecated alias — use buildFrentePanelPrompt */
export const buildAiJerseyFrontPanelPrompt = (
  palette?: BrandPalette,
  options?: JerseyAiPromptOptions
): string =>
  buildFrentePanelPrompt({
    palette,
    options,
  })

/** @deprecated alias — use buildCostaPanelPrompt */
/** @deprecated alias — use buildCostaPanelPrompt */
export const buildAiJerseyBackPanelPrompt = (
  userPrompt: string,
  brief?: ClientBrief,
  palette?: BrandPalette,
  options?: JerseyAiPromptOptions
): string =>
  buildCostaPanelPrompt({
    palette,
    options,
    userPrompt,
    brief,
  })

/** @deprecated alias — use buildMangaEsquerdaPanelPrompt + buildMangaDireitaPanelPrompt */
export function buildAiJerseySleevePanelPrompt(palette?: BrandPalette): string {
  return [buildMangaEsquerdaPanelPrompt({ palette }), buildMangaDireitaPanelPrompt({ palette })].join(
    '\n\n'
  )
}

// ---------------------------------------------------------------------------
// Neck metadata (não desenhar gola no painel)
// ---------------------------------------------------------------------------

export const PRINT_NECK_STYLE_EN: Record<string, string> = {
  gola_classica: 'round neck cut (metadata only — do NOT draw collar, neckline or garment shape)',
  gola_redonda: 'round neck cut (metadata only — do NOT draw collar, neckline or garment shape)',
  gola_v: 'V-neck cut (metadata only — do NOT draw collar, neckline or garment shape)',
  gola_padre: 'button placket collar cut (metadata only — do NOT draw collar, neckline or garment shape)',
  gola_polo: 'polo collar cut (metadata only — do NOT draw collar, neckline or garment shape)',
  gola_italiana: 'Italian collar cut (metadata only — do NOT draw collar, neckline or garment shape)',
  gola_canoa: 'boat neck cut (metadata only — do NOT draw collar, neckline or garment shape)',
  oversized: 'oversized fit (metadata only — do NOT draw garment silhouette)',
  babylook: 'fitted cut (metadata only — do NOT draw garment silhouette)',
  long_manga: 'long-sleeve garment (metadata only — sleeves are separate flat panels)',
}

export function resolvePrintNeckStyleEn(shirtModel: string): string {
  return (
    PRINT_NECK_STYLE_EN[shirtModel] ??
    `${shirtModel} (metadata only — do NOT draw garment silhouette or mannequin)`
  )
}
