import type { BrandPalette } from '#models/art_generation'
import type { ClientBrief } from '#lib/prompt_builder'
import { palettePromptLine } from '#lib/brand_palette'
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

export type PresentationMockupPromptInput = {
  userPrompt: string
  style: string
  shirtModel: string
  palette: BrandPalette
  clientBrief?: ClientBrief
  patternBrief?: string
}

export function buildPresentationMockupPrompt(input: PresentationMockupPromptInput): string {
  const { team, number, player, sequence, quotedSequence } = resolveJerseyIdentity(input.clientBrief)
  const styleHint = STYLE_LABELS_EN[input.style] ?? input.style
  const backVisibleLine = sequence.length
    ? `If the back is visible, add ONLY ${quotedSequence} centered on the back in straight horizontal football typography.`
    : 'If the back is visible, do NOT invent a team name, player number, or player name.'
  const gadBackLine = team
    ? 'Place a smaller logo.jpeg centered on the back above the team name. Do not place logo.jpeg on sleeves.'
    : 'Place a smaller logo.jpeg centered on the upper back below the collar. Do not place logo.jpeg on sleeves.'
  const omittedIdentityRules = [
    !number
      ? 'FORBIDDEN: any player number, including "10" or copying a number from Image 1.'
      : '',
    !player ? 'FORBIDDEN: placeholder player names such as "NOME" / "NAME".' : '',
    !team ? 'FORBIDDEN: placeholder team names such as "TIME" / "TEAM".' : '',
  ].filter(Boolean)

  return [
    'CONTEXT AND ABSOLUTE PRIORITY:',
    'Generate a photorealistic 3D product mockup of a complete football kit on a mannequin/dummy.',
    'This is an ecommerce/catalog presentation image, NOT a flat sublimation production sheet.',
    '',
    'INPUT IMAGES, IN THIS EXACT ORDER:',
    'Image 1 = mockup3d.jpeg: 3D mockup base. Preserve its pose, mannequin type, camera angle, framing, lighting and studio scene.',
    'Image 2 = referencia.jpeg: shirt design reference. Use its graphic pattern, colors, visual style and shirt aesthetics.',
    'Image 3 = logo.jpeg: print shop logo. Reproduce this logo exactly as an emblem, preserving proportions, colors and shape.',
    '',
    'APPLICATION RULES:',
    'Apply the design from referencia.jpeg across the visible shirt fabric, including front, back when visible, sleeves, shorts and socks when present in the mockup base.',
    'Place logo.jpeg on the wearer RIGHT chest, which is viewer-left, around nipple height. Keep it small and crisp. Do not stretch, warp, redraw, simplify, recolor, replace with text, or distort the logo.',
    'The chest logo must follow the shirt curvature and fabric folds subtly, but its internal proportions must remain recognizable and clean.',
    backVisibleLine,
    ...omittedIdentityRules,
    gadBackLine,
    '',
    'DYNAMIC DESIGN BRIEF:',
    input.userPrompt.trim() || 'Use the provided reference design to create a premium football kit mockup.',
    input.patternBrief?.trim() ? `Pattern details: ${input.patternBrief.trim()}` : '',
    `Style: ${styleHint}. Shirt model: ${input.shirtModel}.`,
    `Brand palette: ${palettePromptLine(input.palette, 'en')}.`,
    '',
    '3D RENDERING DETAILS:',
    'Photorealistic dry-fit polyester fabric, natural folds, wrinkles, realistic shadows and soft studio lighting.',
    'Premium clean catalog presentation, high resolution, realistic perspective and depth.',
    'Do not output a flat 4-panel mold sheet, sewing template, label grid, technical print file, or isolated 2D artwork.',
  ]
    .filter(Boolean)
    .join('\n')
}

export function buildPresentationMockupEnrichedPrompt(
  input: PresentationMockupPromptInput
): string {
  const visualPrompt = buildPresentationMockupPrompt(input)
  return [
    '[EstampaFlow - modo mockup 3D]',
    'Saida alvo: mockup 3D fotorrealista para apresentacao/catalogo.',
    'Entradas canonicas: mockup3d.jpeg, referencia.jpeg, logo.jpeg.',
    '',
    '--- Prompt visual enviado ao motor de imagem ---',
    visualPrompt,
  ].join('\n')
}

