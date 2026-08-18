import type { BrandPalette } from '#models/art_generation'

/** Cor de destaque quando informada; senão secundária (sem inventar preto/dourado). */
export function resolveAccentColor(palette: BrandPalette): string {
  const accent = palette.destaque?.trim()
  if (accent) return accent
  return palette.secundaria
}

export function hasAccentColor(palette: BrandPalette): boolean {
  return Boolean(palette.destaque?.trim())
}

export type ColorMode = 'keep_reference' | 'apply_palette'

export function normalizeColorMode(value?: string | null): ColorMode {
  return value === 'apply_palette' ? 'apply_palette' : 'keep_reference'
}

export function normalizeBrandPaletteInput(palette: {
  primaria: string
  secundaria: string
  destaque?: string | null
}): BrandPalette {
  const destaqueRaw = palette.destaque?.trim() ?? ''
  const normalized: BrandPalette = {
    primaria: palette.primaria.toUpperCase(),
    secundaria: palette.secundaria.toUpperCase(),
  }
  if (destaqueRaw) {
    normalized.destaque = destaqueRaw.toUpperCase()
  } else if (palette.destaque !== undefined && palette.destaque !== null) {
    normalized.destaque = ''
  }
  return normalized
}

/** Cor de fundo unificada dos painéis de corpo (frente e costas). */
export function resolveBodyPanelBackground(palette: BrandPalette): string {
  return palette.primaria
}

/** Cor da tipografia programática nas costas (número, nome, time). */
export function resolveBodyPanelInkColor(palette: BrandPalette): string {
  return palette.secundaria
}

/** Linha de paleta para prompts — omite destaque quando não definido. */
export function palettePromptLine(palette: BrandPalette, locale: 'pt' | 'en' = 'pt'): string {
  if (hasAccentColor(palette)) {
    return locale === 'en'
      ? `primary ${palette.primaria}, secondary ${palette.secundaria}, accent ${palette.destaque}`
      : `primária ${palette.primaria}, secundária ${palette.secundaria}, destaque ${palette.destaque}`
  }
  return locale === 'en'
    ? `primary ${palette.primaria}, secondary ${palette.secundaria} (no separate accent color)`
    : `primária ${palette.primaria}, secundária ${palette.secundaria} (sem cor de destaque)`
}

/**
 * Linhas de cor para prompts do composto (futebol + tee).
 * keep_reference = não injetar paleta residual (evita gen 151 / #006400).
 * apply_palette = forçar recoloração do tecido conforme brandPalette.
 */
export function colorModePromptLines(
  palette: BrandPalette,
  colorMode?: string | null,
  locale: 'pt' | 'en' = 'en'
): string[] {
  if (normalizeColorMode(colorMode) === 'apply_palette') {
    return [
      'COLOR MODE = apply_palette.',
      `Recolor the garment fabric / pattern / base colors to match this brand palette: ${palettePromptLine(palette, locale)}.`,
      'When pasting a customer logo/crest, keep the logo artwork recognizable; fabric and pattern follow the palette.',
    ]
  }
  return [
    'COLOR MODE = keep_reference.',
    'Do NOT invent brand-palette colors and do NOT force a stored brand palette.',
    'Preserve fabric pattern colors and logo colors exactly as they appear in the mockup / reference images (Image 1 / Image 3).',
    'FORBIDDEN: injecting unrelated accent colors (for example green) that are not present in those images.',
  ]
}
