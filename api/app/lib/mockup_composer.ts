import { encode as encodeJpeg } from 'jpeg-js'
import { PNG } from 'pngjs'
import { splitJerseyPanelArt, looksLikeFourPanelJerseyComposition, looksLikeTwoPanelJerseyComposition } from '#lib/art_panel_splitter'
import {
  drawCaptainArmband,
  overlayBackBranding,
  overlayFrontBranding,
  wantsCaptainArmband,
} from '#lib/jersey_panel_decorator'
import type { ClientBrief } from '#lib/prompt_builder'
import type { BrandPalette } from '#models/art_generation'

export type MockupComposeOptions = {
  sportsJersey?: boolean
  prompt?: string
  clientBrief?: ClientBrief
  /** Quando a textura veio do motor de imagem, não desenhar tipografia local por cima. */
  skipBrandingOverlay?: boolean
  /** Aplica arte das mangas no manequim 2D (folha 4 painéis). */
  applySleevePanels?: boolean
  /** Textura do motor já é frente+costas completas (ex.: saída do Gemini web). */
  fullCompositionFromMotor?: boolean
}

type RgbaBitmap = {
  width: number
  height: number
  data: Buffer | Uint8Array
}

type JerseyBounds = { x: number; y: number; w: number; h: number }

type JerseyTemplateLayout = {
  torso: JerseyBounds
  sleeveL: JerseyBounds
  sleeveR: JerseyBounds
}

function hexToRgb(hex: string) {
  const h = hex.replace('#', '')
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h
  const n = Number.parseInt(full, 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

function setPixel(canvas: RgbaBitmap, x: number, y: number, r: number, g: number, b: number, a = 255) {
  if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return
  const idx = (canvas.width * y + x) << 2
  canvas.data[idx] = r
  canvas.data[idx + 1] = g
  canvas.data[idx + 2] = b
  canvas.data[idx + 3] = a
}

function fillRect(
  canvas: RgbaBitmap,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: { r: number; g: number; b: number }
) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      setPixel(canvas, x, y, color.r, color.g, color.b, 255)
    }
  }
}

function blitScaledWithAlpha(
  dest: RgbaBitmap,
  src: RgbaBitmap,
  destX: number,
  destY: number,
  destW: number,
  destH: number
) {
  for (let dy = 0; dy < destH; dy++) {
    for (let dx = 0; dx < destW; dx++) {
      const sx = Math.min(src.width - 1, Math.floor((dx / destW) * src.width))
      const sy = Math.min(src.height - 1, Math.floor((dy / destH) * src.height))
      const sIdx = (src.width * sy + sx) << 2
      const x = destX + dx
      const y = destY + dy
      if (x < 0 || y < 0 || x >= dest.width || y >= dest.height) continue
      const alpha = src.data[sIdx + 3] / 255
      if (alpha <= 0) continue
      const dIdx = (dest.width * y + x) << 2
      const inv = 1 - alpha
      dest.data[dIdx] = Math.round(src.data[sIdx] * alpha + dest.data[dIdx] * inv)
      dest.data[dIdx + 1] = Math.round(src.data[sIdx + 1] * alpha + dest.data[dIdx + 1] * inv)
      dest.data[dIdx + 2] = Math.round(src.data[sIdx + 2] * alpha + dest.data[dIdx + 2] * inv)
      dest.data[dIdx + 3] = 255
    }
  }
}

function drawFlatJerseyTemplate(
  canvas: RgbaBitmap,
  centerX: number,
  topY: number,
  palette: BrandPalette,
  side: 'front' | 'back',
  hollow = false
): JerseyTemplateLayout {
  const body = hexToRgb(palette.primaria)
  const trim = hexToRgb(palette.secundaria)
  const bodyW = Math.floor(canvas.width * 0.22)
  const bodyH = Math.floor(canvas.height * 0.62)
  const x0 = centerX - Math.floor(bodyW / 2)
  const y0 = topY
  const x1 = x0 + bodyW
  const y1 = y0 + bodyH

  if (!hollow) {
    fillRect(canvas, x0, y0, x1, y1, body)
  }

  const sleeveW = Math.floor(bodyW * 0.38)
  const sleeveH = Math.floor(bodyH * 0.32)
  const sleeveY = y0 + 36
  const sleeveL = { x: x0 - sleeveW + 8, y: sleeveY, w: sleeveW, h: sleeveH }
  const sleeveR = { x: x1 - 8, y: sleeveY, w: sleeveW, h: sleeveH }

  if (!hollow) {
    fillRect(canvas, sleeveL.x, sleeveL.y, sleeveL.x + sleeveL.w, sleeveL.y + sleeveL.h, trim)
    fillRect(canvas, sleeveR.x, sleeveR.y, sleeveR.x + sleeveR.w, sleeveR.y + sleeveR.h, trim)
  }

  const neckW = Math.floor(bodyW * 0.36)
  const neckX = centerX - Math.floor(neckW / 2)
  if (!hollow) {
    if (side === 'front') {
      fillRect(canvas, neckX, y0 - 6, neckX + neckW, y0 + 22, trim)
    } else {
      fillRect(canvas, neckX, y0 - 4, neckX + neckW, y0 + 18, { r: 20, g: 20, b: 24 })
    }
  }

  return {
    torso: { x: x0 + 16, y: y0 + 28, w: bodyW - 32, h: bodyH - 40 },
    sleeveL,
    sleeveR,
  }
}

function composePresentationMockup(art: RgbaBitmap): Buffer {
  const width = 1600
  const height = 900
  const canvas = new PNG({ width, height, colorType: 6, inputColorType: 6, inputHasAlpha: true }) as RgbaBitmap

  fillRect(canvas, 0, 0, width - 1, height - 1, { r: 235, g: 235, b: 238 })

  const margin = 48
  const maxW = width - margin * 2
  const maxH = height - margin * 2
  const scale = Math.min(maxW / art.width, maxH / art.height)
  const destW = Math.max(1, Math.floor(art.width * scale))
  const destH = Math.max(1, Math.floor(art.height * scale))
  const destX = Math.floor((width - destW) / 2)
  const destY = Math.floor((height - destH) / 2)

  blitScaledWithAlpha(canvas, art, destX, destY, destW, destH)

  return Buffer.from(encodeJpeg({ data: Buffer.from(canvas.data), width, height }, 92).data)
}

function rotateBitmap90CW(src: RgbaBitmap): RgbaBitmap {
  const out = new PNG({
    width: src.height,
    height: src.width,
    colorType: 6,
    inputColorType: 6,
    inputHasAlpha: true,
  }) as RgbaBitmap

  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      const sIdx = (src.width * y + x) << 2
      const dx = src.height - 1 - y
      const dy = x
      const dIdx = (out.width * dy + dx) << 2
      out.data[dIdx] = src.data[sIdx]
      out.data[dIdx + 1] = src.data[sIdx + 1]
      out.data[dIdx + 2] = src.data[sIdx + 2]
      out.data[dIdx + 3] = src.data[sIdx + 3]
    }
  }

  return out
}

/** Mangas do molde GAD são paisagem (53×24 cm) — gira para o slot vertical do manequim. */
function sleeveForMannequin(sleeve: RgbaBitmap): RgbaBitmap {
  if (sleeve.width > sleeve.height * 1.12) {
    return rotateBitmap90CW(sleeve)
  }
  return sleeve
}

function composeMannequin2DMockup(
  art: RgbaBitmap,
  palette: BrandPalette,
  prompt: string,
  brief?: ClientBrief,
  skipBrandingOverlay = false,
  applySleevePanels = false
): Buffer {
  const useFourPanel = applySleevePanels || looksLikeFourPanelJerseyComposition(art)
  const { front, back, sleeveL, sleeveR } = splitJerseyPanelArt(art, {
    layout: useFourPanel ? 'four_panel' : 'auto',
  })
  const width = 1600
  const height = 900
  const canvas = new PNG({ width, height, colorType: 6, inputColorType: 6, inputHasAlpha: true }) as RgbaBitmap

  const bg = applySleevePanels ? { r: 255, g: 255, b: 255 } : { r: 245, g: 245, b: 247 }
  fillRect(canvas, 0, 0, width - 1, height - 1, bg)

  const topY = Math.floor(height * 0.12)
  const hollow = skipBrandingOverlay && !applySleevePanels
  const frontLayout = drawFlatJerseyTemplate(
    canvas,
    Math.floor(width * 0.28),
    topY,
    palette,
    'front',
    hollow
  )
  const backLayout = drawFlatJerseyTemplate(
    canvas,
    Math.floor(width * 0.72),
    topY,
    palette,
    'back',
    hollow
  )

  blitScaledWithAlpha(
    canvas,
    front,
    frontLayout.torso.x,
    frontLayout.torso.y,
    frontLayout.torso.w,
    frontLayout.torso.h
  )
  blitScaledWithAlpha(
    canvas,
    back,
    backLayout.torso.x,
    backLayout.torso.y,
    backLayout.torso.w,
    backLayout.torso.h
  )

  if (applySleevePanels) {
    const mannequinSleeveL = sleeveForMannequin(sleeveL)
    const mannequinSleeveR = sleeveForMannequin(sleeveR)
    blitScaledWithAlpha(
      canvas,
      mannequinSleeveL,
      frontLayout.sleeveL.x,
      frontLayout.sleeveL.y,
      frontLayout.sleeveL.w,
      frontLayout.sleeveL.h
    )
    blitScaledWithAlpha(
      canvas,
      mannequinSleeveR,
      frontLayout.sleeveR.x,
      frontLayout.sleeveR.y,
      frontLayout.sleeveR.w,
      frontLayout.sleeveR.h
    )
    blitScaledWithAlpha(
      canvas,
      mannequinSleeveR,
      backLayout.sleeveL.x,
      backLayout.sleeveL.y,
      backLayout.sleeveL.w,
      backLayout.sleeveL.h
    )
    blitScaledWithAlpha(
      canvas,
      mannequinSleeveL,
      backLayout.sleeveR.x,
      backLayout.sleeveR.y,
      backLayout.sleeveR.w,
      backLayout.sleeveR.h
    )
  }

  if (!skipBrandingOverlay) {
    overlayFrontBranding(canvas, frontLayout.torso, palette, prompt, brief, {
      skipBaseFill: true,
      includeGraphics: false,
      includeTypography: true,
    })
    overlayBackBranding(canvas, backLayout.torso, palette, prompt, brief, {
      skipBaseFill: true,
      includeGraphics: false,
      includeTypography: true,
    })

    if (wantsCaptainArmband(prompt)) {
      drawCaptainArmband(canvas, frontLayout.torso, palette)
    }
  }

  return Buffer.from(encodeJpeg({ data: Buffer.from(canvas.data), width, height }, 90).data)
}

export function composeMockupJpeg(
  artPngBuffer: Buffer,
  palette: BrandPalette,
  options: MockupComposeOptions = {}
): Buffer {
  const art = PNG.sync.read(artPngBuffer) as RgbaBitmap

  if (options.sportsJersey) {
    if (options.skipBrandingOverlay) {
      if (
        options.applySleevePanels !== true &&
        (options.fullCompositionFromMotor || looksLikeTwoPanelJerseyComposition(art)) &&
        !looksLikeFourPanelJerseyComposition(art)
      ) {
        return composePresentationMockup(art)
      }
      return composeMannequin2DMockup(
        art,
        palette,
        options.prompt ?? '',
        options.clientBrief,
        true,
        options.applySleevePanels === true
      )
    }
    return composeMannequin2DMockup(
      art,
      palette,
      options.prompt ?? '',
      options.clientBrief,
      false
    )
  }

  const width = 900
  const height = 1200
  const canvas = new PNG({ width, height, colorType: 6, inputColorType: 6, inputHasAlpha: true }) as RgbaBitmap
  fillRect(canvas, 0, 0, width - 1, height - 1, hexToRgb(palette.secundaria))
  const frontLayout = drawFlatJerseyTemplate(canvas, Math.floor(width / 2), Math.floor(height * 0.1), palette, 'front')
  blitScaledWithAlpha(
    canvas,
    art,
    frontLayout.torso.x,
    frontLayout.torso.y,
    frontLayout.torso.w,
    frontLayout.torso.h
  )
  return Buffer.from(encodeJpeg({ data: Buffer.from(canvas.data), width, height }, 88).data)
}
