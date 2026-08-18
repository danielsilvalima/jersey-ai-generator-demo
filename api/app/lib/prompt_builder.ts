import { silkScreenImageDirectives, sublimationTotalDirectives } from '#lib/art_image_prompt_brief'
import { buildFourPanelMatrizPrompt } from '#lib/four_panel_layout'
import { finalizeSportsMatrizPrompt, resolvePrintNeckStyleEn, buildJerseyMoldNotGarmentRule, buildNoPanelCaptionTextRule, buildSleeveFullBleedRule } from '#lib/jersey_ai_prompt'
import { isAiOnlyJerseyArt } from '#lib/jersey_pipeline_mode'
import type { MoldPanelsConfig } from '#lib/mold_template'
import type { BrandPalette } from '#models/art_generation'
import { palettePromptLine, resolveAccentColor } from '#lib/brand_palette'

export type ClientBrief = {
  clubName?: string
  teamCategory?: string
  modality?: string
  playerNumber?: string
  /** Nome do jogador nas costas (abaixo do número). */
  playerName?: string
  /** @deprecated Legado — preferir playerNumber e playerName. */
  graduationYear?: string
  productionNotes?: string
  /**
   * Só camisa normal (tee). Persistido no brief para regenerate.
   * replace_logos | mockup_ready
   */
  teeReferenceMode?: 'replace_logos' | 'mockup_ready'
  /** keep_reference | apply_palette — usado no composto futebol + tee. */
  colorMode?: 'keep_reference' | 'apply_palette'
}

const STYLE_LABELS_PT: Record<string, string> = {
  cristao: 'estética cristã, tipografia reverente, simbologia religiosa respeitosa',
  streetwear: 'streetwear urbano, tipografia bold, estética urbana impactante',
  anime: 'ilustração estilo anime, linhas limpas, cores vibrantes (sem copiar personagens protegidos)',
  infantil: 'cores vivas, formas simples, tom lúdico adequado ao público infantil',
  minimalista: 'composição minimalista, muito espaço negativo, tipografia refinada',
  premium: 'acabamento premium, detalhes sutis, composição aspiracional',
  oversized: 'composição para área ampla de estampa, proporções pensadas para peça oversized',
}

const STYLE_LABELS_EN: Record<string, string> = {
  cristao: 'reverent Christian sports typography, respectful symbolism',
  streetwear: 'bold urban streetwear, impactful typography',
  anime: 'clean anime-inspired illustration, vibrant flat colors',
  infantil: 'playful kids sports graphic, simple bold shapes',
  minimalista: 'minimal sports graphic, refined typography, negative space',
  premium: 'premium athletic kit aesthetic, subtle details',
  oversized: 'oversized print layout, large bold chest graphic',
}

const SHIRT_MODEL_EN: Record<string, string> = {
  gola_classica: 'classic crew / round neck',
  gola_redonda: 'classic crew / round neck',
  gola_v: 'V-neck',
  gola_padre: 'priest / button placket collar',
  gola_polo: 'polo collar',
  gola_italiana: 'Italian stand collar',
  gola_canoa: 'boat neck',
  oversized: 'oversized crew neck',
  babylook: 'fitted crew neck',
  long_manga: 'long sleeve',
}

/** @deprecated Sports jersey prompts use resolvePrintNeckStyleEn — avoids mannequin bias. */
export { resolvePrintNeckStyleEn } from '#lib/jersey_ai_prompt'

/** Negativo base — bloqueia foto/3D/perspectiva; permite apenas arte 2D plana. */
export const IDEOGRAM_NEGATIVE_PROMPT_BASE = [
  'photograph',
  'photorealistic',
  '3d render',
  '3d model',
  '3d mannequin',
  'cgi',
  'blender render',
  'isometric',
  'perspective view',
  'vanishing point',
  'depth of field',
  'realistic shadows',
  'volumetric lighting',
  'plastic mannequin photo',
  'person wearing',
  'human model',
  'realistic fabric photo',
  'studio product photo',
  'folded shirt',
  'wrinkled fabric',
  'draped clothing',
  'side angle view',
  'blurry text',
  'watermark',
  'real brand logos',
  'nike',
  'adidas',
  'puma',
].join(', ')

/** Extra para sublimação/uniforme — bloqueia foto/3D; permite folha 4 painéis sem rótulos. */
export const IDEOGRAM_NEGATIVE_PROMPT_SPORTS = [
  IDEOGRAM_NEGATIVE_PROMPT_BASE,
  'production labels',
  'FRENTE COSTAS labels',
  'dimension text',
  'footer text',
  'tiny icon',
  'app icon',
  'emoji',
  'clipart sticker',
  'minimal pictogram',
  'small chest badge only',
  'logo floating on empty background',
  'folded miniature shirt',
  'hanging shirt',
  'ghost mannequin',
  'mannequin',
  'manequim',
  'dress form',
  'display mannequin',
  'torso mannequin',
  'model wearing jersey',
  'person wearing shirt',
  'e-commerce product shot',
  'product mockup photo',
  'realistic jersey photo',
  '3d typography',
  'beveled 3d text',
  'gibberish letters',
  'misspelled text',
  'illustrated jersey collar',
  'crew neck ribbing',
  'sleeve cuff trim',
  'fabric shading',
  'gradient on fabric',
  'jersey silhouette outline',
  'folded sleeves',
].join(', ')

/** Delimitador entre registro técnico e prompt visual (sem expor provedor no front). */
export const VISUAL_PROMPT_DELIMITER = '\n---\n[Prompt visual — motor de imagem]\n'

/** @deprecated compatibilidade com gerações antigas */
export const IDEOGRAM_PROMPT_DELIMITER = VISUAL_PROMPT_DELIMITER

export type GenerationPrompts = {
  enrichedPrompt: string
  ideogramPrompt: string
  sportsJersey: boolean
}

const SPORTS_UNIFORM_RE =
  /uniforme|subli|sublima|numera|n[uú]mero\s*\d|#\s*\d|capit[aã]o|faixa diagonal|painel|matriz|interclasse|camiseta de futebol|jersey|soccer kit|football kit/i

/** Estampa no peito / frase / cristã — não entra no fluxo de matriz 4 painéis. */
const CHEST_PRINT_RE =
  /crist[aã]|frase|grunge|streetwear|oversized|estampa no peito|silk|serigraf|religios|coroa de espinho|ele reina|devocional|igreja|gospel/i

function hasEnabledMoldPanels(moldPanels?: MoldPanelsConfig): boolean {
  if (!moldPanels) return false
  return Object.values(moldPanels).some((v) => v === true)
}

export type ProductionMode = 'sublimation_total' | 'chest_print'

export function isSportsJerseyBrief(
  prompt: string,
  brief?: ClientBrief,
  moldPanels?: MoldPanelsConfig,
  productionMode?: ProductionMode
): boolean {
  if (productionMode === 'chest_print') return false
  if (productionMode === 'sublimation_total') return true

  if (CHEST_PRINT_RE.test(prompt) && !SPORTS_UNIFORM_RE.test(prompt)) return false
  if (hasEnabledMoldPanels(moldPanels)) return true
  if (SPORTS_UNIFORM_RE.test(prompt)) return true
  if (brief?.modality && /futebol|futsal|vôlei|volei|basquete|handebol/i.test(brief.modality)) {
    return /uniforme|clube|time|equipe|escudo|futebol|esportiv|subli|camiseta/i.test(prompt)
  }
  return /camiseta|futebol|escudo|clube|esportiv|jersey|soccer|football|gola/i.test(prompt)
}

export function extractGraduationYear(prompt: string, brief?: ClientBrief): string {
  const fromBrief = brief?.graduationYear?.trim()
  if (fromBrief && /^20\d{2}$/.test(fromBrief)) return fromBrief

  const fromPrompt = prompt.match(/\b(20\d{2})\b/)?.[1]
  if (fromPrompt) return fromPrompt

  return ''
}

export function extractPlayerNumber(prompt: string, brief?: ClientBrief): string {
  const fromBrief = brief?.playerNumber?.trim()
  if (fromBrief) return fromBrief.replace(/\D/g, '').slice(0, 2) || fromBrief

  const match = prompt.match(/(?:n[uú]mero|number|#\s*|nº\s*)(\d{1,2})/i)
  if (match?.[1]) return match[1]

  return ''
}

export function extractPlayerName(prompt: string, brief?: ClientBrief): string {
  const fromBrief = brief?.playerName?.trim()
  if (fromBrief) return fromBrief

  const match = prompt.match(/(?:jogador|atleta|nome)\s*[:\-]?\s*([A-Za-zÀ-ÿ][\wÀ-ÿ\s.'-]{1,40})/i)
  return match?.[1]?.trim() ?? ''
}

/** Nome do time só quando o prompt pede uniforme esportivo — não usar campo Dados sozinho. */
export function wantsTeamNameOverlay(prompt: string, brief?: ClientBrief): boolean {
  if (!brief?.clubName?.trim()) return false
  if (CHEST_PRINT_RE.test(prompt)) return false
  return SPORTS_UNIFORM_RE.test(prompt) || /clube|time|equipe|uniforme|futebol|escudo/i.test(prompt)
}

/** Frase entre aspas ou após "frase" no prompt do usuário. */
export function extractQuotedPhrase(prompt: string): string | null {
  const quoted = prompt.match(/"([^"]+)"|'([^']+)'|“([^”]+)”|«([^»]+)»/)
  if (quoted) {
    const text = (quoted[1] ?? quoted[2] ?? quoted[3] ?? quoted[4])?.trim()
    if (text) return text
  }
  const inline = prompt.match(/\bfrase[:\s]+(.+?)(?:\.|$)/i)
  return inline?.[1]?.trim() || null
}

function resolveClubName(_prompt: string, brief?: ClientBrief): string {
  const fromBrief = brief?.clubName?.trim()
  if (fromBrief) return fromBrief.toUpperCase()
  return ''
}

/** Nome do clube para overlay programático — só uniforme esportivo explícito. */
export function resolveClubNameForOverlay(prompt: string, brief?: ClientBrief): string {
  if (!wantsTeamNameOverlay(prompt, brief)) return ''
  return resolveClubName(prompt, brief)
}

/**
 * Prompt enviado ao motor de imagem — deve ser idêntico ao bloco exibido no front (após o delimitador).
 */
export function buildIdeogramPrompt(
  prompt: string,
  style: string,
  shirtModel: string,
  palette: BrandPalette,
  brief?: ClientBrief
): string {
  const sports = isSportsJerseyBrief(prompt, brief)
  const userBrief = prompt.trim()

  if (sports) {
    if (isAiOnlyJerseyArt()) {
      const styleHint = STYLE_LABELS_EN[style] ?? STYLE_LABELS_PT[style] ?? style
      const { primaria: primary, secundaria: secondary } = palette
      const club = brief?.clubName?.trim().toUpperCase() ?? ''
      const number = extractPlayerNumber(prompt, brief)
      const playerName = extractPlayerName(prompt, brief)?.trim().toUpperCase() ?? ''
      const backBits = [club, number, playerName].filter(Boolean)
      const backLine = backBits.length
        ? `Back panel typography only: ${backBits.join(' / ')}.`
        : 'Back panel: no invented team name, number, or player name.'
      return [
        buildJerseyMoldNotGarmentRule(),
        `Sublimation mold sheet: 4 flat panels on black.`,
        `Layout (no captions in image): top row front|back 60×78cm; bottom row left sleeve|right sleeve 53×24cm each.`,
        buildNoPanelCaptionTextRule(),
        buildSleeveFullBleedRule(),
        `Fill ${primary}, graphics/typography ${secondary}.`,
        backLine,
        `Style ${styleHint}. ${userBrief || 'Sports jersey mold.'}`,
      ].join(' ')
    }

    const styleHint = STYLE_LABELS_EN[style] ?? STYLE_LABELS_PT[style] ?? style
    const neck = resolvePrintNeckStyleEn(shirtModel)
    const lines = [
      buildFourPanelMatrizPrompt(userBrief, styleHint, neck, palette, {
        userPrompt: prompt,
        clientBrief: brief,
      }),
      'Use the design brief to adapt each panel — preserve requested typography, icons, and visual identity.',
    ]

    // buildFourPanelMatrizPrompt já inclui frente/costas/mangas + regras de cor em modo IA-only.
    if (!isAiOnlyJerseyArt()) {
      const club = brief?.clubName?.trim()
      if (club) {
        lines.push(`Team / club name on front chest: ${club}.`)
      }
      const num = extractPlayerNumber(prompt, brief)
      if (num) {
        lines.push(`Large player number ${num} on back panel.`)
      }
    }

    lines.push(`Design brief (follow closely): ${userBrief}.`)
    return finalizeSportsMatrizPrompt(lines.join(' '))
  }

  const styleHint = STYLE_LABELS_EN[style] ?? STYLE_LABELS_PT[style] ?? style
  const neck = SHIRT_MODEL_EN[shirtModel] ?? shirtModel
  const { primaria: p, secundaria: s } = palette
  const a = resolveAccentColor(palette)
  const phrase = extractQuotedPhrase(userBrief)

  return [
    `Strictly 2D flat orthographic chest print artwork — top-down view, zero perspective, zero 3D shading.`,
    `Large centered vector graphic filling most of the canvas — not a tiny icon.`,
    `Client design brief: ${userBrief}. Style: ${styleHint}. Shirt: ${neck}.`,
    `Colors: primary ${p}, secondary ${s}, accent ${a}.`,
    phrase
      ? `Render the phrase "${phrase}" in bold legible display typography as part of the artwork.`
      : `Bold legible typography allowed when requested in the brief.`,
    `Flat spot colors, transparent background outside the artwork.`,
  ].join(' ')
}

function buildAuditPrompt(
  prompt: string,
  style: string,
  shirtModel: string,
  palette: BrandPalette,
  brief?: ClientBrief,
  moldPanels?: MoldPanelsConfig
): string {
  const sports = isSportsJerseyBrief(prompt, brief, moldPanels)
  const styleHint = STYLE_LABELS_PT[style] ?? style
  const lines = [
    '[Jersey AI Demo — registro técnico]',
    ...(sports ? sublimationTotalDirectives() : silkScreenImageDirectives()),
    '',
    `Intenção do cliente: ${prompt}`,
    `Estilo aplicado: ${styleHint}`,
    `Modelo de camiseta: ${shirtModel}`,
    `Identidade de cores (marca): ${palettePromptLine(palette, 'pt')}.`,
  ]

  if (brief?.clubName?.trim() && wantsTeamNameOverlay(prompt, brief)) {
    lines.push(`Clube / cliente: ${brief.clubName.trim()}.`)
  }
  if (brief?.teamCategory?.trim()) {
    lines.push(`Equipe / categoria: ${brief.teamCategory.trim()}.`)
  }
  if (brief?.modality?.trim()) {
    lines.push(`Modalidade: ${brief.modality.trim()}.`)
  }
  const num = extractPlayerNumber(prompt, brief)
  if (num) {
    lines.push(
      isAiOnlyJerseyArt()
        ? `Numeração nas costas (desenhada pela IA): ${num}.`
        : `Numeração principal (overlay local — só painel costas): ${num}.`
    )
  }
  const playerName = extractPlayerName(prompt, brief)
  if (playerName) {
    lines.push(
      isAiOnlyJerseyArt()
        ? `Nome do jogador nas costas (desenhado pela IA): ${playerName}.`
        : `Nome do jogador (overlay local — só painel costas, abaixo do número): ${playerName}.`
    )
  }
  if (brief?.clubName?.trim()) {
    lines.push(
      isAiOnlyJerseyArt()
        ? `Nome do time nas costas (desenhado pela IA): ${brief.clubName.trim()}.`
        : `Nome do time (overlay local — só painel costas, acima do número): ${brief.clubName.trim()}.`
    )
  }
  const phrase = extractQuotedPhrase(prompt)
  if (phrase) lines.push(`Frase na estampa: "${phrase}".`)
  if (brief?.productionNotes?.trim()) {
    lines.push(`Observações de produção: ${brief.productionNotes.trim()}.`)
  }

  lines.push(
    isSportsJerseyBrief(prompt, brief, moldPanels)
      ? 'Modo sublimação total 2D: motor de imagem gera folha 4 painéis planos (frente, costas, mangas) — nunca manequim nem mockup 3D; matriz montada localmente.'
      : 'Modo estampa 2D isolada no peito.',
    'Saída obrigatoriamente 2D plana (vista ortográfica de cima) — sem foto, sem 3D, sem perspectiva, sem manequim.'
  )

  return lines.join('\n')
}

export function buildGenerationPrompts(
  prompt: string,
  style: string,
  shirtModel: string,
  palette: BrandPalette,
  brief?: ClientBrief,
  moldPanels?: MoldPanelsConfig,
  productionMode?: ProductionMode
): GenerationPrompts {
  const sportsJersey = isSportsJerseyBrief(prompt, brief, moldPanels, productionMode)
  const ideogramPrompt = buildIdeogramPrompt(prompt, style, shirtModel, palette, brief)
  const enrichedPrompt = `${buildAuditPrompt(prompt, style, shirtModel, palette, brief, moldPanels)}${VISUAL_PROMPT_DELIMITER}${ideogramPrompt}`

  return { enrichedPrompt, ideogramPrompt, sportsJersey }
}

export function buildEnrichedPrompt(
  prompt: string,
  style: string,
  shirtModel: string,
  palette: BrandPalette,
  brief?: ClientBrief
): string {
  return buildGenerationPrompts(prompt, style, shirtModel, palette, brief).enrichedPrompt
}

export function splitEnrichedPrompt(enriched: string): {
  audit: string
  visualPrompt: string | null
} {
  const legacy = '\n---\n[Enviado ao Ideogram]\n'
  const idx =
    enriched.indexOf(VISUAL_PROMPT_DELIMITER) >= 0
      ? enriched.indexOf(VISUAL_PROMPT_DELIMITER)
      : enriched.indexOf(legacy)
  const delim =
    enriched.indexOf(VISUAL_PROMPT_DELIMITER) >= 0 ? VISUAL_PROMPT_DELIMITER : legacy
  if (idx === -1) {
    return { audit: enriched, visualPrompt: null }
  }
  return {
    audit: enriched.slice(0, idx).trim(),
    visualPrompt: enriched.slice(idx + delim.length).trim() || null,
  }
}
