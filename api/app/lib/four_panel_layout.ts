import sharp from 'sharp'
import type { BrandPalette } from '#models/art_generation'
import { hasAccentColor, resolveAccentColor, resolveBodyPanelBackground } from '#lib/brand_palette'
import type { ClientBrief } from '#lib/prompt_builder'
import {
  buildAiFlatSheetTechnicalConstraints,
  buildAiJerseyBackPanelPrompt,
  buildAiJerseyFrontPanelPrompt,
  buildAiJerseyPaletteColorRules,
  buildMangaDireitaPanelPrompt,
  buildMangaEsquerdaPanelPrompt,
} from '#lib/jersey_ai_prompt'
import { buildGadGabaritoMatrizPrompt } from '#lib/gad_gabarito_prompt'
import { isAiOnlyJerseyArt } from '#lib/jersey_pipeline_mode'
import {
  CLIENT_MOLD_REF_REGIONS,
  looksLikeClientMoldReference,
  MOLD_PX_PER_CM,
  type NormRect,
} from '#lib/client_mold_layout'
import { composeBodyPanelFromReference } from '#lib/front_panel_from_reference'
import { prepareGadBackPanel, prepareGadSleevePanel } from '#lib/gad_kit_composer'
import type { ElementPositions } from '#lib/reference_overlay'
import {
  looksLikeLogoReference,
} from '#lib/logo_reference_layout'
import { splitJerseyPanelArt, looksLikeFourPanelJerseyComposition, looksLikeTwoPanelJerseyComposition } from '#lib/art_panel_splitter'
import {
  bitmapFromPngBuffer,
  bitmapToPngBuffer,
  blitScaledWithAlpha,
  createBitmap,
  hexToRgb,
  type RgbaBitmap,
} from '#lib/rgba_bitmap'

/** Layout legado (mangas verticais 25×55 cm) — compatibilidade com folhas já geradas. */
const LEGACY_BBOX_W = 1804
const LEGACY_BBOX_H = 1340

export const LEGACY_FOUR_PANEL_REGIONS: Record<'front' | 'back' | 'sleeveL' | 'sleeveR', NormRect> = {
  front: { x: 0, y: 0, w: 720 / LEGACY_BBOX_W, h: 960 / LEGACY_BBOX_H },
  back: { x: 752 / LEGACY_BBOX_W, y: 0, w: 720 / LEGACY_BBOX_W, h: 960 / LEGACY_BBOX_H },
  sleeveL: { x: 1504 / LEGACY_BBOX_W, y: 0, w: 300 / LEGACY_BBOX_W, h: 660 / LEGACY_BBOX_H },
  sleeveR: { x: 1504 / LEGACY_BBOX_W, y: 680 / LEGACY_BBOX_H, w: 300 / LEGACY_BBOX_W, h: 660 / LEGACY_BBOX_H },
}

/** Dimensões canônicas (molde sublimação, 12 px/cm). */
export const CANONICAL_BODY_W = Math.round(60 * MOLD_PX_PER_CM)
export const CANONICAL_FRONT_H = Math.round(78 * MOLD_PX_PER_CM)
export const CANONICAL_BACK_H = Math.round(78 * MOLD_PX_PER_CM)
export const CANONICAL_SLEEVE_W = Math.round(53 * MOLD_PX_PER_CM)
export const CANONICAL_SLEEVE_H = Math.round(24 * MOLD_PX_PER_CM)

const PANEL_GAP = 32
const SLEEVE_STACK_GAP = 20
const SHEET_BG = { r: 0, g: 0, b: 0 }
const MIN_SLEEVE_COVERAGE = 0.22

const BODY_ROW_H = CANONICAL_BACK_H
const SHEET_W = CANONICAL_BODY_W + PANEL_GAP + CANONICAL_BODY_W + PANEL_GAP + CANONICAL_SLEEVE_W
const SHEET_H = BODY_ROW_H + SLEEVE_STACK_GAP + CANONICAL_SLEEVE_H

export type { NormRect }

/** Regiões normalizadas na folha 4 painéis gerada (layout GAD). */
export const FOUR_PANEL_REGIONS: Record<'front' | 'back' | 'sleeveL' | 'sleeveR', NormRect> = {
  front: {
    x: 0,
    y: (BODY_ROW_H - CANONICAL_FRONT_H) / SHEET_H,
    w: CANONICAL_BODY_W / SHEET_W,
    h: CANONICAL_FRONT_H / SHEET_H,
  },
  back: {
    x: (CANONICAL_BODY_W + PANEL_GAP) / SHEET_W,
    y: 0,
    w: CANONICAL_BODY_W / SHEET_W,
    h: CANONICAL_BACK_H / SHEET_H,
  },
  sleeveL: {
    x: (CANONICAL_BODY_W + PANEL_GAP + CANONICAL_BODY_W + PANEL_GAP) / SHEET_W,
    y: 0,
    w: CANONICAL_SLEEVE_W / SHEET_W,
    h: CANONICAL_SLEEVE_H / SHEET_H,
  },
  sleeveR: {
    x: (CANONICAL_BODY_W + PANEL_GAP + CANONICAL_BODY_W - CANONICAL_SLEEVE_W) / 2 / SHEET_W,
    y: (BODY_ROW_H + SLEEVE_STACK_GAP) / SHEET_H,
    w: CANONICAL_SLEEVE_W / SHEET_W,
    h: CANONICAL_SLEEVE_H / SHEET_H,
  },
}

/** @deprecated use CANONICAL_FRONT_H / CANONICAL_BACK_H */
export const CANONICAL_BODY_H = CANONICAL_BACK_H

/**
 * Grade 2×2 que a API OpenAI costuma devolver em 1536×1024:
 * frente | costas (linha de cima), manga E | manga D (linha de baixo).
 * Margem interna evita gutter preto entre quadrantes.
 */
const TWO_BY_TWO_INSET = 0.008
const TWO_BY_TWO_HALF = 0.5 - TWO_BY_TWO_INSET

export const FOUR_PANEL_2X2_REGIONS: Record<'front' | 'back' | 'sleeveL' | 'sleeveR', NormRect> = {
  front: { x: TWO_BY_TWO_INSET, y: TWO_BY_TWO_INSET, w: TWO_BY_TWO_HALF, h: TWO_BY_TWO_HALF },
  back: {
    x: 0.5 + TWO_BY_TWO_INSET,
    y: TWO_BY_TWO_INSET,
    w: TWO_BY_TWO_HALF,
    h: TWO_BY_TWO_HALF,
  },
  sleeveL: { x: TWO_BY_TWO_INSET, y: 0.5 + TWO_BY_TWO_INSET, w: TWO_BY_TWO_HALF, h: TWO_BY_TWO_HALF },
  sleeveR: {
    x: 0.5 + TWO_BY_TWO_INSET,
    y: 0.5 + TWO_BY_TWO_INSET,
    w: TWO_BY_TWO_HALF,
    h: TWO_BY_TWO_HALF,
  },
}

/** Aspect ratio recomendado para geração (paisagem, próximo ao molde GAD). */
export const FOUR_PANEL_ASPECT_HINT = '1536x1024 landscape'

export function buildFourPanelMatrizPrompt(
  userBrief: string,
  styleHint: string,
  neck: string,
  palette: BrandPalette,
  options?: { userPrompt?: string; clientBrief?: ClientBrief; hasPrintShopLogo?: boolean }
): string {
  const { primaria: primary, secundaria: secondary } = palette
  const accent = resolveAccentColor(palette)
  const aiOpts = { hasPrintShopLogo: options?.hasPrintShopLogo === true }

  const backPanelLine = isAiOnlyJerseyArt()
    ? buildAiJerseyBackPanelPrompt(
        options?.userPrompt ?? userBrief,
        options?.clientBrief,
        palette,
        aiOpts
      )
    : 'FULL solid rectangle filled with primary garment color only (flat print panel, NOT a t-shirt silhouette). Typography applied locally after generation.'

  const frontPanelLine = isAiOnlyJerseyArt()
    ? buildAiJerseyFrontPanelPrompt(palette, aiOpts)
    : 'reference artwork centered with visible margin on all four sides (~24% inset from panel edges); art max ~38% of panel — do NOT fill edge-to-edge.'

  const sleeveLeftLine = isAiOnlyJerseyArt()
    ? buildMangaEsquerdaPanelPrompt({ palette, options: aiOpts })
    : '3) Top-right landscape strip (53×24 cm ratio) — left sleeve mold panel: horizontal bands/icons scaled to cover fully.'

  const sleeveRightLine = isAiOnlyJerseyArt()
    ? buildMangaDireitaPanelPrompt({ palette, options: aiOpts })
    : '4) Bottom-center landscape strip (53×24 cm ratio) — right sleeve mold panel: mirror or match top sleeve.'

  const layoutLines = isAiOnlyJerseyArt()
    ? [
        `1) Top-left portrait panel (60×78 cm ratio) — front body mold:\n${frontPanelLine}`,
        `2) Top-center portrait panel (60×78 cm ratio) — back body mold:\n${backPanelLine}`,
        `3) Top-right landscape strip (53×24 cm) — left sleeve mold:\n${sleeveLeftLine}`,
        `4) Bottom-center landscape strip (53×24 cm) — right sleeve mold:\n${sleeveRightLine}`,
      ]
    : [
        `1) LEFT portrait panel (60×78 cm ratio) — front torso mold: ${frontPanelLine}`,
        `2) CENTER portrait panel (60×78 cm ratio) — back body mold: ${backPanelLine}`,
        '3) TOP-RIGHT landscape panel (53×24 cm ratio) — left sleeve mold: horizontal strip, crown/icons/typography scaled to cover fully.',
        '4) BOTTOM-CENTER landscape panel (53×24 cm ratio) — right sleeve mold: mirror or match top sleeve, centered under front+back.',
      ]

  return [
    buildAiFlatSheetTechnicalConstraints(),
    'Strictly 2D flat orthographic sublimation print artwork sheet — NOT a 3D shirt mockup, NOT a photo, NOT a mannequin, NOT camiseta.',
    'Exactly FOUR separate rectangular flat panels on a SOLID PURE BLACK background (#000000) between panels — no gray, no gradient.',
    ...layoutLines,
    isAiOnlyJerseyArt() ? buildGadGabaritoMatrizPrompt() : '',
    isAiOnlyJerseyArt() ? buildAiJerseyPaletteColorRules(palette) : '',
    'Inside each panel use garment base color where needed; never leave large empty gray areas inside panel rectangles.',
    hasAccentColor(palette)
      ? `Base garment colors: primary ${primary}, secondary ${secondary}, accent ${accent}.`
      : `Base garment colors: primary ${primary}, secondary ${secondary} only (no separate accent color).`,
    `Visual style: ${styleHint}. Neck/cut metadata (do NOT render as garment shape): ${neck}.`,
    'Flat spot colors, sharp edges, zero perspective, zero fabric folds, no mannequin, no garment silhouette.',
    'No dimension labels, no footer text, no panel titles, no production metadata in the image.',
    `User instruction: ${userBrief}`,
  ]
    .filter(Boolean)
    .join(' ')
}

function opaqueCoverage(bitmap: RgbaBitmap): number {
  let opaque = 0
  for (let i = 3; i < bitmap.data.length; i += 4) {
    if (bitmap.data[i] > 24) opaque++
  }
  return opaque / Math.max(1, bitmap.width * bitmap.height)
}

async function preparePanelCover(
  panel: RgbaBitmap,
  width: number,
  height: number,
  fillHex: string
): Promise<RgbaBitmap> {
  const input = bitmapToPngBuffer(panel)
  const output = await normalizeReferencePanelBuffer(input, width, height, fillHex)
  return bitmapFromPngBuffer(output)
}

async function normalizeReferencePanelBuffer(
  buffer: Buffer,
  width: number,
  height: number,
  fillHex: string
): Promise<Buffer> {
  const bg = hexToRgb(fillHex)
  let pipeline = sharp(buffer).flatten({ background: fillHex })

  try {
    pipeline = pipeline.trim({ threshold: 20, background: bg })
  } catch {
    // Reference has no trimmable border — keep flattened image.
  }

  return pipeline
    .resize(width, height, {
      fit: 'cover',
      position: 'centre',
      background: fillHex,
    })
    .png()
    .toBuffer()
}

async function preparePanelFromBuffer(
  buffer: Buffer,
  width: number,
  height: number,
  fillHex: string
): Promise<RgbaBitmap> {
  const output = await normalizeReferencePanelBuffer(buffer, width, height, fillHex)
  return bitmapFromPngBuffer(output)
}

async function cropReferenceRegion(referencePng: Buffer, region: NormRect): Promise<Buffer> {
  const art = bitmapFromPngBuffer(referencePng)
  const x0 = Math.round(region.x * art.width)
  const y0 = Math.round(region.y * art.height)
  const w = Math.max(1, Math.round(region.w * art.width))
  const h = Math.max(1, Math.round(region.h * art.height))
  return sharp(referencePng)
    .extract({
      left: Math.min(x0, Math.max(0, art.width - 1)),
      top: Math.min(y0, Math.max(0, art.height - 1)),
      width: Math.min(w, art.width - x0),
      height: Math.min(h, art.height - y0),
    })
    .png()
    .toBuffer()
}

async function bodySideStrip(bodyBuffer: Buffer, side: 'left' | 'right'): Promise<Buffer> {
  const meta = await sharp(bodyBuffer).metadata()
  const w = meta.width ?? 100
  const h = meta.height ?? 100
  const stripW = Math.max(1, Math.floor(w * 0.3))
  const left = side === 'left' ? 0 : Math.max(0, w - stripW)
  return sharp(bodyBuffer)
    .extract({ left, top: 0, width: Math.min(stripW, w - left), height: h })
    .png()
    .toBuffer()
}

async function buildSleeveFallback(
  front: RgbaBitmap,
  width: number,
  height: number,
  fillHex: string
): Promise<RgbaBitmap> {
  const frontBuf = bitmapToPngBuffer(front)
  const stripBuf = await bodySideStrip(frontBuf, 'left')
  return preparePanelFromBuffer(stripBuf, width, height, fillHex)
}

async function prepareSleevePanel(
  sleeve: RgbaBitmap,
  front: RgbaBitmap,
  _referencePng: Buffer | undefined,
  width: number,
  height: number,
  fillHex: string
): Promise<RgbaBitmap> {
  const prepared = await preparePanelCover(sleeve, width, height, fillHex)
  if (opaqueCoverage(prepared) >= MIN_SLEEVE_COVERAGE) {
    return prepared
  }
  return buildSleeveFallback(front, width, height, fillHex)
}

export type NormalizeFourPanelOptions = {
  referencePng?: Buffer
  elementPositions?: ElementPositions
}

type ReferencePanelSources = {
  front: Buffer
  back: Buffer
  sleeveL: Buffer
  sleeveR: Buffer
}

type ReferenceSourceKind = 'client_mold' | 'sheet' | 'two_panel' | 'logo'

async function extractClientMoldSources(referencePng: Buffer): Promise<ReferencePanelSources> {
  const [front, back, sleeveL, sleeveR] = await Promise.all([
    cropReferenceRegion(referencePng, CLIENT_MOLD_REF_REGIONS.front),
    cropReferenceRegion(referencePng, CLIENT_MOLD_REF_REGIONS.back),
    cropReferenceRegion(referencePng, CLIENT_MOLD_REF_REGIONS.sleeveL),
    cropReferenceRegion(referencePng, CLIENT_MOLD_REF_REGIONS.sleeveR),
  ])
  return { front, back, sleeveL, sleeveR }
}

async function resolveReferenceSources(
  referencePng: Buffer
): Promise<{ kind: ReferenceSourceKind; sources: ReferencePanelSources }> {
  const art = bitmapFromPngBuffer(referencePng)
  const ratio = art.width / Math.max(1, art.height)

  if (looksLikeClientMoldReference(art)) {
    return {
      kind: 'client_mold',
      sources: await extractClientMoldSources(referencePng),
    }
  }

  if (looksLikeFourPanelJerseyComposition(art)) {
    const panels = splitJerseyPanelArt(art, { layout: 'four_panel' })
    return {
      kind: 'sheet',
      sources: {
        front: bitmapToPngBuffer(panels.front),
        back: bitmapToPngBuffer(panels.back),
        sleeveL: bitmapToPngBuffer(panels.sleeveL),
        sleeveR: bitmapToPngBuffer(panels.sleeveR),
      },
    }
  }

  if (looksLikeTwoPanelJerseyComposition(art)) {
    const mid = Math.floor(art.width / 2)
    const [front, back] = await Promise.all([
      sharp(referencePng)
        .extract({ left: 0, top: 0, width: mid, height: art.height })
        .png()
        .toBuffer(),
      sharp(referencePng)
        .extract({ left: mid, top: 0, width: art.width - mid, height: art.height })
        .png()
        .toBuffer(),
    ])
    const [sleeveL, sleeveR] = await Promise.all([
      bodySideStrip(front, 'left'),
      bodySideStrip(back, 'right'),
    ])
    return { kind: 'two_panel', sources: { front, back, sleeveL, sleeveR } }
  }

  if (looksLikeLogoReference(art) || ratio < 1.25) {
    return {
      kind: 'logo',
      sources: {
        front: referencePng,
        back: referencePng,
        sleeveL: referencePng,
        sleeveR: referencePng,
      },
    }
  }

  return {
    kind: 'logo',
    sources: {
      front: referencePng,
      back: referencePng,
      sleeveL: referencePng,
      sleeveR: referencePng,
    },
  }
}

function composeSheetFromPanels(
  front: RgbaBitmap,
  back: RgbaBitmap,
  sleeveL: RgbaBitmap,
  sleeveR: RgbaBitmap
): Buffer {
  const canvas = createBitmap(SHEET_W, SHEET_H, SHEET_BG)
  const frontY = BODY_ROW_H - front.height

  blitScaledWithAlpha(canvas, front, { x: 0, y: frontY, w: CANONICAL_BODY_W, h: front.height })
  blitScaledWithAlpha(canvas, back, {
    x: CANONICAL_BODY_W + PANEL_GAP,
    y: 0,
    w: CANONICAL_BODY_W,
    h: back.height,
  })
  blitScaledWithAlpha(canvas, sleeveL, {
    x: CANONICAL_BODY_W + PANEL_GAP + CANONICAL_BODY_W + PANEL_GAP,
    y: 0,
    w: CANONICAL_SLEEVE_W,
    h: CANONICAL_SLEEVE_H,
  })
  const sleeveRX = Math.floor((CANONICAL_BODY_W + PANEL_GAP + CANONICAL_BODY_W - CANONICAL_SLEEVE_W) / 2)
  blitScaledWithAlpha(canvas, sleeveR, {
    x: sleeveRX,
    y: BODY_ROW_H + SLEEVE_STACK_GAP,
    w: CANONICAL_SLEEVE_W,
    h: CANONICAL_SLEEVE_H,
  })

  return bitmapToPngBuffer(canvas)
}

export type ComposeFourPanelFromReferenceOptions = {
  prompt?: string
  clientBrief?: ClientBrief
  /** Onde aplicar a referência: frente / costas / ambos. */
  elementPositions?: ElementPositions
}

function resolveReferencePlacement(positions?: ElementPositions): {
  onFront: boolean
  onBack: boolean
} {
  if (!positions) return { onFront: true, onBack: true }
  const onFront = positions.frente !== false
  const onBack = positions.costas === true
  // Guarantees at least one panel receives the reference.
  if (!onFront && !onBack) return { onFront: true, onBack: false }
  return { onFront, onBack }
}

/**
 * Monta folha 4 painéis a partir da referência (logo, folha técnica ou mockup).
 * Sem chamada à API de imagem.
 */
export async function composeFourPanelSheetFromReference(
  referencePng: Buffer,
  palette: BrandPalette,
  options: ComposeFourPanelFromReferenceOptions = {}
): Promise<Buffer> {
  const { kind, sources } = await resolveReferenceSources(referencePng)
  const coverFill = palette.primaria
  const { prompt = '', clientBrief, elementPositions } = options
  const { onFront, onBack } = resolveReferencePlacement(elementPositions)

  if (kind === 'logo') {
    const bg = resolveBodyPanelBackground(palette)

    const frontPng = onFront
      ? await composeBodyPanelFromReference(sources.front, {
          fit: 'contain',
          background: bg,
          width: CANONICAL_BODY_W,
          height: CANONICAL_FRONT_H,
        })
      : await sharp({
          create: {
            width: CANONICAL_BODY_W,
            height: CANONICAL_FRONT_H,
            channels: 4,
            background: bg,
          },
        })
          .png()
          .toBuffer()

    const backPng = onBack
      ? await composeBodyPanelFromReference(sources.back, {
          fit: 'cover',
          background: bg,
          width: CANONICAL_BODY_W,
          height: CANONICAL_BACK_H,
        })
      : null

    const front = bitmapFromPngBuffer(frontPng)
    const backPanel = backPng
      ? bitmapFromPngBuffer(backPng)
      : prepareGadBackPanel(CANONICAL_BODY_W, CANONICAL_BACK_H, palette, prompt, clientBrief)

    const [sleeveL, sleeveR] = await Promise.all([
      prepareGadSleevePanel(sources.sleeveL, CANONICAL_SLEEVE_W, CANONICAL_SLEEVE_H, palette),
      prepareGadSleevePanel(sources.sleeveR, CANONICAL_SLEEVE_W, CANONICAL_SLEEVE_H, palette),
    ])
    return composeSheetFromPanels(front, backPanel, sleeveL, sleeveR)
  }

  const [front, back, sleeveL, sleeveR] = await Promise.all([
    preparePanelFromBuffer(sources.front, CANONICAL_BODY_W, CANONICAL_FRONT_H, coverFill),
    preparePanelFromBuffer(sources.back, CANONICAL_BODY_W, CANONICAL_BACK_H, coverFill),
    preparePanelFromBuffer(sources.sleeveL, CANONICAL_SLEEVE_W, CANONICAL_SLEEVE_H, coverFill),
    preparePanelFromBuffer(sources.sleeveR, CANONICAL_SLEEVE_W, CANONICAL_SLEEVE_H, coverFill),
  ])

  return composeSheetFromPanels(front, back, sleeveL, sleeveR)
}

/**
 * Recompõe a folha IA: detecta painéis reais (conteúdo ≠ preto), force cover nos retângulos canônicos.
 */
export async function normalizeFourPanelSheet(
  rawPng: Buffer,
  palette: BrandPalette,
  options: NormalizeFourPanelOptions = {}
): Promise<Buffer> {
  const fillHex = palette.primaria
  const art = bitmapFromPngBuffer(rawPng)

  const { splitAiSheetByContent, fitAllPanelsCover } = await import('#lib/panel_content_fitter')
  const detected = splitAiSheetByContent(art)
  const panels =
    detected ??
    splitJerseyPanelArt(art, {
      layout: looksLikeFourPanelJerseyComposition(art) ? 'four_panel' : 'auto',
    })

  const fitted = await fitAllPanelsCover(
    panels,
    {
      front: { w: CANONICAL_BODY_W, h: CANONICAL_FRONT_H },
      back: { w: CANONICAL_BODY_W, h: CANONICAL_BACK_H },
      sleeve: { w: CANONICAL_SLEEVE_W, h: CANONICAL_SLEEVE_H },
    },
    palette
  )

  // [LOCAL-OFF] Modo IA-only: não substituir frente/costas/mangas por composição local.
  if (isAiOnlyJerseyArt()) {
    return composeSheetFromPanels(fitted.front, fitted.back, fitted.sleeveL, fitted.sleeveR)
  }

  const referenceFrontOnly =
    Boolean(options.referencePng) && options.elementPositions?.costas !== true

  if (referenceFrontOnly && options.referencePng) {
    const bodyBg = resolveBodyPanelBackground(palette)
    const frontPng = await composeBodyPanelFromReference(options.referencePng, {
      fit: 'contain',
      background: bodyBg,
      palette,
      width: CANONICAL_BODY_W,
      height: CANONICAL_FRONT_H,
    })
    fitted.front = bitmapFromPngBuffer(frontPng)
    fitted.back = createBitmap(CANONICAL_BODY_W, CANONICAL_BACK_H, hexToRgb(bodyBg))

    const [sleeveL, sleeveR] = await Promise.all([
      prepareGadSleevePanel(options.referencePng, CANONICAL_SLEEVE_W, CANONICAL_SLEEVE_H, palette),
      prepareGadSleevePanel(options.referencePng, CANONICAL_SLEEVE_W, CANONICAL_SLEEVE_H, palette),
    ])
    fitted.sleeveL = sleeveL
    fitted.sleeveR = sleeveR
  } else if (options.referencePng) {
    const sleeveLCov = opaqueCoverage(fitted.sleeveL)
    const sleeveRCov = opaqueCoverage(fitted.sleeveR)
    if (sleeveLCov < MIN_SLEEVE_COVERAGE) {
      fitted.sleeveL = await prepareSleevePanel(
        fitted.sleeveL,
        fitted.front,
        options.referencePng,
        CANONICAL_SLEEVE_W,
        CANONICAL_SLEEVE_H,
        fillHex
      )
    }
    if (sleeveRCov < MIN_SLEEVE_COVERAGE) {
      fitted.sleeveR = await prepareSleevePanel(
        fitted.sleeveR,
        fitted.back,
        options.referencePng,
        CANONICAL_SLEEVE_W,
        CANONICAL_SLEEVE_H,
        fillHex
      )
    }
  }

  return composeSheetFromPanels(fitted.front, fitted.back, fitted.sleeveL, fitted.sleeveR)
}
