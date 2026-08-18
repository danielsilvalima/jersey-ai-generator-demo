import sharp from 'sharp'
import type { ClientBrief } from '#lib/prompt_builder'
import { resolveBodyPanelBackground } from '#lib/brand_palette'
import { knockOutEdgeConnectedBackground } from '#lib/reference_background_normalize'
import {
  extractGraduationYear,
  extractPlayerName,
  extractPlayerNumber,
  extractQuotedPhrase,
} from '#lib/prompt_builder'
import {
  bitmapFromPngBuffer,
  blitScaledWithAlpha,
  createBitmap,
  fillRect,
  hexToRgb,
  type Rect,
  type RgbaBitmap,
} from '#lib/rgba_bitmap'
import { drawBackShoulderStripes } from '#lib/jersey_panel_decorator'
import {
  drawTtfLargeNumberInRect,
  drawTtfTextOnBitmap,
  fitFontSize,
} from '#lib/ttf_text_renderer'
import type { BrandPalette } from '#models/art_generation'

export type KitCopy = {
  backTop: string
  backBottom: string
  frontTopLeft: string
  frontBottomRight: string
}

let grungeSeed = 0x2f4a7c11

function rnd(): number {
  grungeSeed = (grungeSeed * 1_103_515_245 + 12_345) & 0x7fffffff
  return grungeSeed / 0x7fffffff
}

function resetGrungeSeed(referencePng: Buffer) {
  grungeSeed = referencePng.length ^ 0x5a5a5a5a
}

async function trimLogoBuffer(referencePng: Buffer, bgHex: string): Promise<Buffer> {
  const bg = hexToRgb(bgHex)
  try {
    return await sharp(referencePng)
      .flatten({ background: bgHex })
      .trim({ threshold: 18, background: bg })
      .png()
      .toBuffer()
  } catch {
    return sharp(referencePng).flatten({ background: bgHex }).png().toBuffer()
  }
}

function paintSplatterDisk(
  canvas: RgbaBitmap,
  cx: number,
  cy: number,
  radius: number,
  color: { r: number; g: number; b: number },
  alpha: number
) {
  const r2 = radius * radius
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) continue
      const dx = x - cx
      const dy = y - cy
      if (dx * dx + dy * dy > r2) continue
      const idx = (canvas.width * y + x) << 2
      const a = alpha / 255
      const inv = 1 - a
      canvas.data[idx] = Math.round(color.r * a + canvas.data[idx] * inv)
      canvas.data[idx + 1] = Math.round(color.g * a + canvas.data[idx + 1] * inv)
      canvas.data[idx + 2] = Math.round(color.b * a + canvas.data[idx + 2] * inv)
      canvas.data[idx + 3] = 255
    }
  }
}

/** Bordas com respingos / grunge (referência GAD Sport). */
export function paintEdgeGrunge(canvas: RgbaBitmap, palette: BrandPalette, intensity = 1): void {
  const color = hexToRgb(palette.primaria)
  const w = canvas.width
  const h = canvas.height
  const count = Math.floor(w * h * 0.045 * intensity)

  for (let i = 0; i < count; i++) {
    const zone = rnd()
    let x: number
    let y: number
    if (zone < 0.34) {
      x = rnd() * w
      y = rnd() * h * 0.24
    } else if (zone < 0.68) {
      x = rnd() * w
      y = h - rnd() * h * 0.24
    } else if (zone < 0.84) {
      x = rnd() * w * 0.14
      y = rnd() * h
    } else {
      x = w - rnd() * w * 0.14
      y = rnd() * h
    }
    const radius = 2 + Math.floor(rnd() * 14)
    const alpha = 120 + Math.floor(rnd() * 110)
    paintSplatterDisk(canvas, Math.floor(x), Math.floor(y), radius, color, alpha)
  }
}

/** Gotejamento no topo (mangas). */
export function paintTopDrips(canvas: RgbaBitmap, palette: BrandPalette): void {
  const color = hexToRgb(palette.primaria)
  const w = canvas.width
  const bandH = Math.floor(canvas.height * 0.28)

  for (let x = 0; x < w; x += 6) {
    const dripW = 4 + Math.floor(rnd() * 10)
    const dripH = Math.floor(bandH * (0.35 + rnd() * 0.65))
    fillRect(
      canvas,
      { x, y: 0, w: dripW, h: dripH },
      color,
      170 + Math.floor(rnd() * 70)
    )
  }
}

function drawStackedMicrotext(
  canvas: RgbaBitmap,
  anchorX: number,
  anchorY: number,
  text: string,
  color: { r: number; g: number; b: number },
  maxWidth: number,
  align: 'left' | 'right' = 'left'
) {
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length === 0) return

  const lines: string[] = []
  let current = words[0]
  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`
    if (measureLineWidth(next, maxWidth) <= maxWidth) {
      current = next
    } else {
      lines.push(current)
      current = words[i]
    }
  }
  lines.push(current)

  const lineH = Math.max(10, Math.floor(canvas.height * 0.028))
  lines.forEach((line, i) => {
    const fontSize = fitFontSize(line, maxWidth, lineH, 'BebasNeue')
    const tw = fontSize * line.length * 0.42
    const x = align === 'left' ? anchorX : anchorX - tw
    const y = anchorY + i * (lineH + 2) + fontSize
    drawTtfTextOnBitmap(canvas, line.toUpperCase(), x, y, fontSize, color, 'BebasNeue', 'left')
  })
}

function measureLineWidth(text: string, maxWidth: number): number {
  return fitFontSize(text, maxWidth, 40, 'BebasNeue') * text.length * 0.42
}

export function resolveJerseyBackNumber(prompt: string, brief?: ClientBrief): string {
  return extractPlayerNumber(prompt, brief)
}

export function resolveKitCopy(prompt: string, brief?: ClientBrief): KitCopy {
  const year = extractGraduationYear(prompt, brief)
  const quoted = extractQuotedPhrase(prompt)?.toUpperCase()

  const backTopMatch = prompt.match(/n[oó]s\s+somos\s+o\s+futuro/i)
  const backTop = backTopMatch
    ? backTopMatch[0].toUpperCase().replace(/\s+/g, ' ') + (backTopMatch[0].endsWith(',') ? '' : ',')
    : year
      ? `${year} NÓS SOMOS O FUTURO,`
      : brief?.teamCategory?.trim().toUpperCase() || 'NÓS SOMOS O FUTURO,'

  const bottomMatch = prompt.match(/o\s+melhor\s+ou\s+nada!?/i)
  const backBottom = bottomMatch
    ? bottomMatch[0].toUpperCase().replace(/\s+/g, ' ')
    : quoted || 'O MELHOR OU NADA!'

  const focusMatch = prompt.match(/foco\s+for[cç]a\s+f[eé]/i)
  const frontTopLeft = focusMatch
    ? focusMatch[0].toUpperCase().replace(/\s+/g, ' ')
    : 'FOCO FORÇA FÉ'

  const disciplineMatch = prompt.match(/disciplina\s+const[aâ]ncia\s+evolu[cç][aã]o/i)
  const frontBottomRight = disciplineMatch
    ? disciplineMatch[0].toUpperCase().replace(/\s+/g, ' ')
    : 'DISCIPLINA CONSTÂNCIA EVOLUÇÃO'

  return { backTop, backBottom, frontTopLeft, frontBottomRight }
}

async function coverLogoLayer(
  referencePng: Buffer,
  width: number,
  height: number,
  bgHex: string,
  paddingRatio = 0.02
): Promise<RgbaBitmap> {
  const trimmed = await trimLogoBuffer(referencePng, bgHex)
  const pad = paddingRatio
  const innerW = Math.max(1, Math.floor(width * (1 - pad * 2)))
  const innerH = Math.max(1, Math.floor(height * (1 - pad * 2)))

  const covered = await sharp(trimmed)
    .resize(innerW, innerH, { fit: 'cover', position: 'centre' })
    .png()
    .toBuffer()

  const bg = hexToRgb(bgHex)
  const output = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: bg.r, g: bg.g, b: bg.b, alpha: 1 },
    },
  })
    .composite([{ input: covered, gravity: 'center' }])
    .png()
    .toBuffer()

  return bitmapFromPngBuffer(output)
}

/**
 * Frente estilo tech pack GAD: logo em cover + grunge nas bordas + microtextos.
 */
export async function prepareGadFrontPanel(
  referencePng: Buffer,
  width: number,
  height: number,
  palette: BrandPalette,
  prompt: string,
  brief?: ClientBrief
): Promise<RgbaBitmap> {
  resetGrungeSeed(referencePng)
  const bg = palette.secundaria
  const canvas = await coverLogoLayer(referencePng, width, height, bg, 0.03)
  paintEdgeGrunge(canvas, palette, 1.15)

  const copy = resolveKitCopy(prompt, brief)
  const ink = hexToRgb(palette.primaria)
  const pad = Math.floor(width * 0.04)

  drawStackedMicrotext(canvas, pad, Math.floor(height * 0.06), copy.frontTopLeft, ink, width * 0.22, 'left')
  drawStackedMicrotext(
    canvas,
    width - pad,
    height - Math.floor(height * 0.2),
    copy.frontBottomRight,
    ink,
    width * 0.24,
    'right'
  )

  const year = extractGraduationYear(prompt, brief)
  if (year) {
    const yearSize = fitFontSize(year, width * 0.2, height * 0.06, 'BebasNeue')
    drawTtfTextOnBitmap(
      canvas,
      year,
      width - pad,
      Math.floor(height * 0.1) + yearSize,
      yearSize,
      ink,
      'BebasNeue',
      'right'
    )
  }

  return canvas
}

/**
 * Costas estilo tech pack GAD: número grande + frases + grunge.
 */
export function prepareGadBackPanel(
  width: number,
  height: number,
  palette: BrandPalette,
  prompt: string,
  brief?: ClientBrief
): RgbaBitmap {
  const canvas = createBitmap(width, height, hexToRgb(palette.secundaria))
  const rect: Rect = { x: 0, y: 0, w: width, h: height }

  paintEdgeGrunge(canvas, palette, 0.95)
  drawBackShoulderStripes(canvas, rect, palette)

  const copy = resolveKitCopy(prompt, brief)
  const ink = hexToRgb(palette.primaria)
  const pad = Math.floor(width * 0.05)

  const club = brief?.clubName?.trim()
  const playerName = extractPlayerName(prompt, brief)
  const number = resolveJerseyBackNumber(prompt, brief)

  if (club) {
    const clubSize = fitFontSize(club.toUpperCase(), width * 0.9, height * 0.078, 'BebasNeue')
    drawTtfTextOnBitmap(
      canvas,
      club.toUpperCase(),
      width / 2,
      Math.floor(height * 0.12) + clubSize * 0.85,
      clubSize,
      ink,
      'BebasNeue',
      'center'
    )
  } else {
    const topSize = fitFontSize(copy.backTop, width * 0.92, height * 0.07, 'BebasNeue')
    drawTtfTextOnBitmap(
      canvas,
      copy.backTop,
      width / 2,
      Math.floor(height * 0.12) + topSize * 0.85,
      topSize,
      ink,
      'BebasNeue',
      'center'
    )
  }

  if (number) {
    drawTtfLargeNumberInRect(canvas, rect, number, ink)
  }

  if (playerName) {
    const nameSize = fitFontSize(playerName.toUpperCase(), width * 0.9, height * 0.085, 'BebasNeue')
    drawTtfTextOnBitmap(
      canvas,
      playerName.toUpperCase(),
      width / 2,
      Math.floor(height * 0.88) + nameSize * 0.2,
      nameSize,
      ink,
      'BebasNeue',
      'center'
    )
  } else {
    const bottomSize = fitFontSize(copy.backBottom, width * 0.9, height * 0.065, 'BebasNeue')
    drawTtfTextOnBitmap(
      canvas,
      copy.backBottom,
      width / 2,
      Math.floor(height * 0.84) + bottomSize * 0.5,
      bottomSize,
      ink,
      'BebasNeue',
      'center'
    )
  }

  drawStackedMicrotext(canvas, width - pad, height - pad * 3, copy.frontTopLeft, ink, width * 0.2, 'right')

  return canvas
}

/**
 * Manga estilo GAD: gotejamento + ícone (topo da logo) + faixa horizontal da arte.
 */
export async function prepareGadSleevePanel(
  referencePng: Buffer,
  width: number,
  height: number,
  palette: BrandPalette
): Promise<RgbaBitmap> {
  resetGrungeSeed(referencePng)
  const bg = resolveBodyPanelBackground(palette)
  const canvas = createBitmap(width, height, hexToRgb(bg))
  paintTopDrips(canvas, palette)

  const trimmed = knockOutEdgeConnectedBackground(await trimLogoBuffer(referencePng, bg), bg)
  const meta = await sharp(trimmed).metadata()
  const srcW = meta.width ?? 100
  const srcH = meta.height ?? 100

  const iconH = Math.max(1, Math.floor(srcH * 0.42))
  const iconBuf = await sharp(trimmed)
    .extract({ left: 0, top: 0, width: srcW, height: iconH })
    .png()
    .toBuffer()

  const bandBuf = await sharp(trimmed)
    .resize(Math.floor(width * 0.88), Math.floor(height * 0.42), { fit: 'inside' })
    .png()
    .toBuffer()

  const icon = bitmapFromPngBuffer(iconBuf)
  const band = bitmapFromPngBuffer(bandBuf)

  const iconDestH = Math.floor(height * 0.38)
  const iconDestW = Math.floor(width * 0.42)
  blitScaledWithAlpha(canvas, icon, {
    x: Math.floor((width - iconDestW) / 2),
    y: Math.floor(height * 0.22),
    w: iconDestW,
    h: iconDestH,
  })

  const bandW = Math.min(width - 16, band.width)
  const bandH = Math.floor(height * 0.34)
  blitScaledWithAlpha(canvas, band, {
    x: Math.floor((width - bandW) / 2),
    y: Math.floor(height * 0.58),
    w: bandW,
    h: bandH,
  })

  return canvas
}
