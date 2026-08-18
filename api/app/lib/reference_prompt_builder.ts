import type { BrandPalette } from '#models/art_generation'
import { palettePromptLine } from '#lib/brand_palette'
import type { ClientBrief } from '#lib/prompt_builder'
import { extractPlayerName, extractPlayerNumber } from '#lib/prompt_builder'
import { isAiOnlyJerseyArt } from '#lib/jersey_pipeline_mode'
import type { ElementPositions } from '#lib/reference_overlay'
import {
  buildAllJerseyPanelPrompts,
  buildJerseyMoldNotGarmentRule,
  buildNoPanelCaptionTextRule,
  finalizeSportsMatrizPrompt,
  resolvePrintNeckStyleEn,
  buildMasterImageRules,
  buildSleeveFullBleedRule,
} from '#lib/jersey_ai_prompt'
import { buildFourPanelMatrizPrompt } from '#lib/four_panel_layout'
import { hasAccentColor, resolveAccentColor } from '#lib/brand_palette'
import { buildPrintShopLogoMotorPrompt } from '#lib/print_shop_logo_composer'
import {
  buildAllOverLayoutPromptRules,
  buildCrestCenteredFrontRule,
  buildPatternBriefPromptBlock,
  isAllOverPattern,
  normalizeArtLayout,
  type ArtLayout,
} from '#lib/art_layout'
import {
  buildHorizontalTypographyRule,
  buildTeamNamePlacementPrompt,
  normalizeTeamNamePlacement,
  type TeamNamePlacement,
} from '#lib/team_name_placement'

const STYLE_LABELS_EN: Record<string, string> = {
  cristao: 'Christian / faith-inspired streetwear',
  streetwear: 'urban streetwear',
  anime: 'anime illustration',
  infantil: 'playful kids',
  minimalista: 'minimal clean',
  premium: 'premium luxury',
  oversized: 'oversized street fit',
}

const DEFAULT_USER_INSTRUCTION =
  'Create a flat 4-panel sublimation print sheet using the attached reference artwork — not a mannequin mockup.'

function resolvePlacementLabel(positions?: ElementPositions): {
  onFront: boolean
  onBack: boolean
  label: string
} {
  if (!positions) return { onFront: true, onBack: true, label: 'front and back panels' }
  const onFront = positions.frente !== false
  const onBack = positions.costas === true
  if (onFront && onBack) return { onFront, onBack, label: 'front and back panels' }
  if (onBack && !onFront) return { onFront: false, onBack: true, label: 'back panel only' }
  return { onFront: true, onBack: false, label: 'front panel only' }
}

function buildBackNumberPlayerPrompt(number: string, playerName: string): string {
  const bits: string[] = []
  if (number) bits.push(`player number "${number}" large center (straight horizontal)`)
  if (playerName) bits.push(`player name "${playerName}" below (straight horizontal)`)
  if (!bits.length) {
    return 'Back panel: do NOT invent a player number or player name.'
  }
  return `Back panel: ${bits.join(', ')}. Prefer clean primary background behind typography.`
}

export type BuildReferenceAiPromptInput = {
  userPrompt: string
  style: string
  shirtModel: string
  palette: BrandPalette
  productionMode: string
  clientBrief?: ClientBrief
  elementPositions?: ElementPositions
  hasPrintShopLogo?: boolean
  artLayout?: ArtLayout | string
  patternBrief?: string
  teamNamePlacement?: TeamNamePlacement | string
}

/**
 * Prompt curto enviado ao motor — folha 4 painéis, sem manequim.
 * Modo IA-only: confia na saída da IA; backend só recorta para exibir.
 */
function buildSimpleReferenceVisualPrompt(input: BuildReferenceAiPromptInput): string {
  const {
    userPrompt,
    style,
    palette,
    clientBrief,
    elementPositions,
    hasPrintShopLogo,
    artLayout,
    patternBrief,
    teamNamePlacement,
  } = input
  const styleHint = STYLE_LABELS_EN[style] ?? style
  const { primaria: primary, secundaria: secondary } = palette
  const club = clientBrief?.clubName?.trim().toUpperCase() ?? ''
  const number = extractPlayerNumber(userPrompt, clientBrief)
  const playerName = extractPlayerName(userPrompt, clientBrief)?.trim().toUpperCase() ?? ''
  const layout = normalizeArtLayout(artLayout)
  const allOver = isAllOverPattern(layout)
  const namePlacement = normalizeTeamNamePlacement(teamNamePlacement)
  const refOnFrontOnly = elementPositions?.frente !== false && elementPositions?.costas !== true

  const frontRule = allOver
    ? buildAllOverLayoutPromptRules(primary, secondary)
    : refOnFrontOnly
      ? buildCrestCenteredFrontRule(primary)
      : `Front panel: flat print composition on ${primary}, no border or frame around artwork.`

  const sleeveRule = allOver
    ? 'Sleeves (53×24 cm each): fill EDGE-TO-EDGE with the SAME all-over pattern language as the front (continuous visual family). No crest, no logos, no typography on sleeves.'
    : buildSleeveFullBleedRule()

  const parts = [
    buildMasterImageRules(),
    buildJerseyMoldNotGarmentRule(),
    `Sublimation mold sheet: 4 flat panels on black (#000000).`,
    `Layout (do NOT write these words inside the image): top-left front 60×78cm, top-right back 60×78cm, bottom-left left sleeve 53×24cm, bottom-right right sleeve 53×24cm.`,
    buildNoPanelCaptionTextRule(),
    buildHorizontalTypographyRule(),
    sleeveRule,
    `Panel fill color ${primary}. Graphics and back typography ${secondary}.`,
    frontRule,
    buildTeamNamePlacementPrompt(namePlacement, club),
    buildBackNumberPlayerPrompt(number, playerName),
    buildPatternBriefPromptBlock(patternBrief ?? ''),
  ].filter(Boolean)

  if (hasPrintShopLogo) {
    parts.push(buildPrintShopLogoMotorPrompt())
  }

  parts.push(`Style ${styleHint}. ${userPrompt.trim() || 'Use attached reference.'}`)
  return parts.join(' ')
}

/**
 * Prompt VISUAL enviado ao motor de imagem (OpenAI/Gemini) — não é o texto de auditoria.
 */
export function buildReferenceAiVisualPrompt(input: BuildReferenceAiPromptInput): string {
  if (isAiOnlyJerseyArt()) {
    return buildSimpleReferenceVisualPrompt(input)
  }

  const {
    userPrompt,
    style,
    shirtModel,
    palette,
    clientBrief,
    elementPositions,
    hasPrintShopLogo,
    artLayout,
    patternBrief,
  } = input

  const styleHint = STYLE_LABELS_EN[style] ?? style
  const neck = resolvePrintNeckStyleEn(shirtModel)
  const userBrief = userPrompt.trim() || DEFAULT_USER_INSTRUCTION
  const placement = resolvePlacementLabel(elementPositions)
  const layout = normalizeArtLayout(artLayout)
  const allOver = isAllOverPattern(layout)
  const { primaria: primary, secundaria: secondary } = palette

  const layoutCore = buildFourPanelMatrizPrompt(userBrief, styleHint, neck, palette, {
    userPrompt,
    clientBrief,
    hasPrintShopLogo,
  })

  const accent = resolveAccentColor(palette)

  const panelPrompts = buildAllJerseyPanelPrompts({
    palette,
    options: { hasPrintShopLogo },
    userPrompt,
    brief: clientBrief,
  })

  const backPanelAiTypography = panelPrompts.costa
  const frontPanelAi = allOver
    ? buildAllOverLayoutPromptRules(primary, secondary)
    : panelPrompts.frente
  const sleevePanelAi = allOver
    ? 'SLEEVES: same all-over pattern language as front, edge-to-edge, no crest/logos/typography.'
    : [panelPrompts.mangaEsquerda, panelPrompts.mangaDireita].join('\n\n')

  const placementRules = [
    `Apply the attached reference artwork primarily on: ${placement.label}.`,
    placement.onFront
      ? hasAccentColor(palette)
        ? `${frontPanelAi} Cohesive spray/drip/urban treatments; use ALL palette colors including accent ${accent}.`
        : `${frontPanelAi} Use primary and secondary palette colors.`
      : hasAccentColor(palette)
        ? 'FRONT panel: do NOT paste the reference logo; create a complementary flat panel using primary/secondary/accent only (may be solid or subtle pattern).'
        : 'FRONT panel: do NOT paste the reference logo; create a complementary flat panel using primary/secondary only (may be solid or subtle pattern).',
    placement.onBack || isAiOnlyJerseyArt()
      ? backPanelAiTypography
      : 'BACK panel: full-bleed RECTANGLE (60×78) — garment color/pattern only; NEVER draw a shirt/mannequin silhouette.',
    sleevePanelAi,
    buildPatternBriefPromptBlock(patternBrief ?? ''),
    hasPrintShopLogo ? buildPrintShopLogoMotorPrompt() : '',
  ]
    .filter(Boolean)
    .join(' ')

  const paletteLock = hasAccentColor(palette)
    ? [
        `MANDATORY brand palette — all three colors must be clearly visible in the artwork:`,
        `${palettePromptLine(palette, 'en')}.`,
        'Do not output a blue-and-white-only sheet if accent is gold/yellow — use accent for numbers, icons, bands or highlights.',
        'CRITICAL: FRONT and BACK must both be FLAT filled rectangles (print panels). Forbidden: shirt outline, mannequin, torso cutout, garment mockup shape.',
      ].join(' ')
    : [
        `MANDATORY brand palette — primary and secondary must be clearly visible:`,
        `${palettePromptLine(palette, 'en')}.`,
        'CRITICAL: FRONT and BACK must both be FLAT filled rectangles (print panels). Forbidden: shirt outline, mannequin, torso cutout, garment mockup shape.',
      ].join(' ')

  return finalizeSportsMatrizPrompt([layoutCore, placementRules, paletteLock].join(' '))
}

/**
 * Registro técnico (auditoria) + prompts — modo localização vs IA.
 */
export function buildReferenceEnrichedPrompt(
  userPrompt: string,
  style: string,
  shirtModel: string,
  palette: BrandPalette,
  productionMode: string,
  options?: {
    mode?: 'local' | 'ai'
    clientBrief?: ClientBrief
    elementPositions?: ElementPositions
    visualPrompt?: string
    hasPrintShopLogo?: boolean
    artLayout?: ArtLayout | string
    patternBrief?: string
    teamNamePlacement?: TeamNamePlacement | string
  }
): { enrichedPrompt: string; visualPromptMatriz: string; visualPromptMockup: string } {
  const styleHint = STYLE_LABELS_EN[style] ?? style
  const neck = resolvePrintNeckStyleEn(shirtModel)
  const userBrief = userPrompt.trim() || DEFAULT_USER_INSTRUCTION
  const mode = options?.mode ?? 'local'
  const placement = resolvePlacementLabel(options?.elementPositions)
  const layout = normalizeArtLayout(options?.artLayout)
  const namePlacement = normalizeTeamNamePlacement(options?.teamNamePlacement)

  const visualPrompt =
    options?.visualPrompt ??
    (mode === 'ai'
      ? buildReferenceAiVisualPrompt({
          userPrompt,
          style,
          shirtModel,
          palette,
          productionMode,
          clientBrief: options?.clientBrief,
          elementPositions: options?.elementPositions,
          hasPrintShopLogo: options?.hasPrintShopLogo,
          artLayout: options?.artLayout,
          patternBrief: options?.patternBrief,
          teamNamePlacement: options?.teamNamePlacement,
        })
      : '')

  const header =
    mode === 'ai'
      ? '[EstampaFlow — modo referência + IA (V2)]'
      : '[EstampaFlow — modo referência + composição local]'

  const enrichedPrompt = [
    header,
    `Modo produção: ${productionMode}`,
    `Layout da arte: ${layout}`,
    `Nome do time: ${namePlacement}`,
    options?.patternBrief?.trim() ? `Brief do padrão: ${options.patternBrief.trim()}` : '',
    `Prompt do usuário: ${userBrief}`,
    `Estilo: ${style} | Modelo: ${shirtModel}`,
    `Paleta: ${palettePromptLine(palette, 'pt')}`,
    `Posição da referência: ${placement.label}`,
    options?.hasPrintShopLogo
      ? isAiOnlyJerseyArt()
        ? 'Logo da estamparia: sim (overlay local pós-motor nos painéis finais)'
        : 'Logo da estamparia: sim (2ª imagem anexada ao motor + instruções no prompt)'
      : '',
    '',
    mode === 'ai'
      ? [
          '--- Prompt visual enviado ao motor de imagem ---',
          visualPrompt,
          '',
          '--- Pós-processo ---',
          isAiOnlyJerseyArt()
            ? options?.hasPrintShopLogo
              ? 'Motor IA (somente referência anexada) → recorte dos 4 painéis → overlay local da logo na frente e costas.'
              : 'Motor IA → recorte dos 4 painéis — sem pós-processo na arte.'
            : '4 painéis (frente, costas, manga E, manga D) — mockup desativado por enquanto.',
        ].join('\n')
      : [
          '--- Saída alvo: 4 painéis (local) ---',
          'Frente/costas 60×78 cm conforme placement; mangas E/D.',
          'Mockup desativado por enquanto.',
          `Contexto visual: ${styleHint}, ${neck}.`,
        ].join('\n'),
  ].join('\n')

  const enrichedPromptClean = enrichedPrompt
    .split('\n')
    .filter((line, i, arr) => line !== '' || arr[i - 1] !== '')
    .join('\n')

  return {
    enrichedPrompt: enrichedPromptClean,
    visualPromptMatriz: visualPrompt || enrichedPrompt,
    visualPromptMockup: visualPrompt || enrichedPrompt,
  }
}

/** @deprecated mantido para compatibilidade de imports */
export function buildReferenceMatrizPrompt(
  userPrompt: string,
  style: string,
  shirtModel: string,
  palette: BrandPalette
): string {
  return buildReferenceEnrichedPrompt(userPrompt, style, shirtModel, palette, 'sublimation_total')
    .visualPromptMatriz
}

/** @deprecated mantido para compatibilidade de imports */
export function buildReferenceMockupPrompt(
  userPrompt: string,
  style: string,
  shirtModel: string,
  palette: BrandPalette
): string {
  return buildReferenceEnrichedPrompt(userPrompt, style, shirtModel, palette, 'sublimation_total')
    .visualPromptMockup
}
