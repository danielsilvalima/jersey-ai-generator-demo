/**
 * Pattern Job contract (V2) — short prompt, seamless tile, no text/logos.
 * Lab may skip the API and pass a fixture PNG into composePanelMold.
 */
import type { BrandPalette } from '#models/art_generation'
import { palettePromptLine } from '#lib/brand_palette'
import sharp from 'sharp'

export type PatternJobInput = {
  palette: BrandPalette
  patternBrief: string
}

/** Prompt ceiling: keep under ~80 lines / short paragraph. */
export function buildPatternJobPrompt(input: PatternJobInput): string {
  const brief = input.patternBrief.trim() || 'dynamic diagonal sports jersey pattern'
  return [
    'Create a SEAMLESS TILEABLE sports jersey pattern (square image).',
    `Colors: ${palettePromptLine(input.palette, 'en')}.`,
    `Motif: ${brief}.`,
    'Full-bleed pattern only. No text, no numbers, no logos, no crest, no jersey outline, no mannequin, no mockup.',
    'Output a flat 2D repeating pattern suitable for sublimation fabric print.',
  ].join(' ')
}

/**
 * Deterministic lab fixture — diagonal bands from palette (0 AI tokens).
 * Used when scenario B needs a patternPng without calling OpenAI.
 */
export async function buildLabPatternFixture(
  palette: BrandPalette,
  size = 1024
): Promise<Buffer> {
  const { data } = await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: palette.primaria || '#FFFFFF',
    },
  })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const secondary = hex(palette.secundaria || '#0D4A2E')
  const accent = hex(palette.destaque || '#E8C021')
  const primary = hex(palette.primaria || '#FFFFFF')

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) << 2
      const band = Math.floor(((x + y * 0.65) / size) * 7) % 3
      const c = band === 0 ? secondary : band === 1 ? accent : primary
      data[i] = c.r
      data[i + 1] = c.g
      data[i + 2] = c.b
      data[i + 3] = 255
    }
  }

  return sharp(data, { raw: { width: size, height: size, channels: 4 } }).png().toBuffer()
}

function hex(value: string): { r: number; g: number; b: number } {
  const h = value.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = Number.parseInt(full.slice(0, 6), 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}
