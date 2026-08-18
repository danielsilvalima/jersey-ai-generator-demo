import sharp from 'sharp'
import { MOLD_PX_PER_CM } from '#lib/client_mold_layout'
import {
  GAD_FRONT_ART_INSET_RATIO,
  GAD_FRONT_ART_MAX_COVER_RATIO,
  GAD_FRONT_REFERENCE_CENTER_Y_RATIO,
} from '#lib/jersey_ai_prompt'
import { prepareReferenceArtLayer } from '#lib/reference_background_normalize'
import { resolveBodyPanelBackground } from '#lib/brand_palette'
import type { BrandPalette } from '#models/art_generation'
import type { Rect } from '#lib/rgba_bitmap'
import { innerRect } from '#lib/rgba_bitmap'

/** Painel de corpo (frente/costas) — 60 × 78 cm (preview 12 px/cm). */
export const BODY_PANEL_CM = { w: 60, h: 78 } as const
export const BODY_PANEL_W = Math.round(BODY_PANEL_CM.w * MOLD_PX_PER_CM)
export const BODY_PANEL_H = Math.round(BODY_PANEL_CM.h * MOLD_PX_PER_CM)

/** Margem interna alinhada ao gabarito GAD. */
export const BODY_PANEL_ART_INSET_RATIO = GAD_FRONT_ART_INSET_RATIO

export function insetBodyPanelArtRect(outer: Rect, ratio = BODY_PANEL_ART_INSET_RATIO): Rect {
  const pad = Math.max(6, Math.floor(Math.min(outer.w, outer.h) * ratio))
  return innerRect(outer, pad)
}

/** @deprecated use BODY_PANEL_* */
export const FRONT_PANEL_CM = BODY_PANEL_CM
export const FRONT_PANEL_W = BODY_PANEL_W
export const FRONT_PANEL_H = BODY_PANEL_H

export type BodyPanelFit = 'cover' | 'contain'
export type FrontPanelFit = BodyPanelFit

/**
 * Coloca a arte de referência no retângulo do corpo (60×78 cm).
 * Fundo primário + arte sem canvas branco da referência.
 */
export async function composeBodyPanelFromReference(
  referencePng: Buffer,
  options: {
    fit?: BodyPanelFit
    background?: string
    width?: number
    height?: number
    palette?: BrandPalette
  } = {}
): Promise<Buffer> {
  const fit = options.fit ?? 'contain'
  const background =
    options.background ??
    (options.palette ? resolveBodyPanelBackground(options.palette) : '#ffffff')
  const width = options.width ?? BODY_PANEL_W
  const height = options.height ?? BODY_PANEL_H
  const maxArtW = Math.max(1, Math.floor(width * GAD_FRONT_ART_MAX_COVER_RATIO))
  const maxArtH = Math.max(1, Math.floor(height * GAD_FRONT_ART_MAX_COVER_RATIO))

  const artPng = await prepareReferenceArtLayer(referencePng, background)

  const innerBuf = await sharp(artPng)
    .resize(maxArtW, maxArtH, {
      fit: fit === 'cover' ? 'cover' : 'inside',
      position: 'centre',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer()

  const artMeta = await sharp(innerBuf).metadata()
  const artW = artMeta.width ?? maxArtW
  const artH = artMeta.height ?? maxArtH
  const minY = Math.floor(height * GAD_FRONT_ART_INSET_RATIO)
  const maxY = height - minY - artH
  const centerY = Math.floor(height * GAD_FRONT_REFERENCE_CENTER_Y_RATIO)
  const offsetY = Math.min(maxY, Math.max(minY, centerY - Math.floor(artH / 2)))
  const offsetX = Math.floor((width - artW) / 2)

  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background,
    },
  })
    .composite([{ input: innerBuf, left: offsetX, top: offsetY }])
    .png()
    .toBuffer()
}

/** @deprecated use composeBodyPanelFromReference */
export async function composeFrontPanelFromReference(
  referencePng: Buffer,
  options: { fit?: FrontPanelFit; background?: string; palette?: BrandPalette } = {}
): Promise<Buffer> {
  return composeBodyPanelFromReference(referencePng, options)
}
