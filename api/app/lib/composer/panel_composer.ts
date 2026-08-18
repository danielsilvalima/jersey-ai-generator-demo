/**
 * V2 deterministic panel composer.
 * IA supplies optional patternPng only — never typography, logos, or mold layout.
 *
 * @see api/docs/PROPOSTA_V2_ARQUITETURA_MODULAR.md
 */
import sharp from 'sharp'
import { PRINT_DPI, resolveEnabledPanels, type MoldPanelKey } from '#lib/mold_template'
import type { BrandPalette } from '#models/art_generation'
import { resolveBodyPanelBackground } from '#lib/brand_palette'
import {
  bitmapFromPngBuffer,
  bitmapToPngBuffer,
  blitScaledWithAlpha,
  cmToPx,
  createBitmap,
  hexToRgb,
  type Rect,
} from '#lib/rgba_bitmap'
import type { MatrizComposeOptions, MatrizComposeResult } from '#lib/matriz_composer'
import { CLIENT_MOLD_CM } from '#lib/client_mold_layout'
import { drawFrontTeamNameLarge, overlayBackBranding } from '#lib/jersey_panel_decorator'
import type { ClientBrief } from '#lib/prompt_builder'
import {
  preparePrintShopLogoBitmap,
} from '#lib/print_shop_logo_composer'
import {
  ANCHOR_BACK_BRAND,
  ANCHOR_BRAND_CHEST,
  ANCHOR_CLIENT_ART_HERO,
  ANCHOR_CREST_CHEST,
} from '#lib/composer/anchors_gad'
import { prepareCrestStamp } from '#lib/composer/crest_stamp'
import {
  getScenario,
  mergePlugins,
  type ScenarioPlugins,
} from '#lib/scenarios/catalog'
import { resolveScenario } from '#lib/scenarios/resolve_scenario'

const BODY_W = cmToPx(CLIENT_MOLD_CM.front.w, PRINT_DPI)
const BODY_H = cmToPx(CLIENT_MOLD_CM.front.h, PRINT_DPI)
const SLEEVE_W = cmToPx(CLIENT_MOLD_CM.sleeve.w, PRINT_DPI)
const SLEEVE_H = cmToPx(CLIENT_MOLD_CM.sleeve.h, PRINT_DPI)

export type PanelComposerInput = {
  palette: BrandPalette
  printShopLogoPng: Buffer
  clientCrestPng?: Buffer
  /**
   * Output of Pattern Job (or lab fixture).
   * Required when plugins.allOverPattern is true.
   */
  patternPng?: Buffer
  clientBrief?: ClientBrief
  prompt?: string
  style?: string
  moldPanels?: MatrizComposeOptions['moldPanels']
  scenarioId?: string
  plugins?: Partial<ScenarioPlugins>
  /** Legacy adapter knobs */
  artLayout?: string
  teamNamePlacement?: string
}

async function solidPanel(w: number, h: number, background: string): Promise<Buffer> {
  return sharp({
    create: { width: w, height: h, channels: 4, background },
  })
    .png()
    .toBuffer()
}

/** Cover-fill art onto canvas (full-bleed pattern). */
async function coverFillPanel(
  artPng: Buffer,
  canvasW: number,
  canvasH: number,
  background: string
): Promise<Buffer> {
  const fitted = await sharp(artPng)
    .resize(canvasW, canvasH, { fit: 'cover', position: 'centre' })
    .png()
    .toBuffer()
  return sharp({
    create: { width: canvasW, height: canvasH, channels: 4, background },
  })
    .composite([{ input: fitted, left: 0, top: 0 }])
    .png()
    .toBuffer()
}

async function placeCenteredStamp(
  panelPng: Buffer,
  stampPng: Buffer,
  anchor: { xRatio: number; yRatio: number; maxWidthRatio: number }
): Promise<Buffer> {
  const canvas = bitmapFromPngBuffer(panelPng)
  const logo = bitmapFromPngBuffer(stampPng)
  const maxW = Math.max(8, Math.floor(canvas.width * anchor.maxWidthRatio))
  const maxH = Math.max(8, Math.floor(canvas.height * anchor.maxWidthRatio * 1.25))
  const scale = Math.min(maxW / logo.width, maxH / logo.height)
  const w = Math.max(1, Math.floor(logo.width * scale))
  const h = Math.max(1, Math.floor(logo.height * scale))
  const cx = Math.floor(canvas.width * anchor.xRatio)
  const cy = Math.floor(canvas.height * anchor.yRatio)
  const dest: Rect = {
    x: Math.max(0, cx - Math.floor(w / 2)),
    y: Math.max(0, cy - Math.floor(h / 2)),
    w,
    h,
  }
  blitScaledWithAlpha(canvas, logo, dest)
  return bitmapToPngBuffer(canvas)
}

async function placeBrandFront(panelPng: Buffer, logoPng: Buffer): Promise<Buffer> {
  const stamp = await preparePrintShopLogoBitmap(logoPng)
  return placeCenteredStamp(panelPng, bitmapToPngBuffer(stamp), ANCHOR_BRAND_CHEST)
}

async function placeBrandBack(panelPng: Buffer, logoPng: Buffer): Promise<Buffer> {
  const stamp = await preparePrintShopLogoBitmap(logoPng)
  const canvas = bitmapFromPngBuffer(panelPng)
  const logo = stamp
  const maxW = Math.max(8, Math.floor(canvas.width * ANCHOR_BACK_BRAND.maxWidthRatio))
  const maxH = Math.max(8, Math.floor(canvas.height * ANCHOR_BACK_BRAND.maxWidthRatio * 1.15))
  const scale = Math.min(maxW / logo.width, maxH / logo.height)
  const w = Math.max(1, Math.floor(logo.width * scale))
  const h = Math.max(1, Math.floor(logo.height * scale))
  const dest: Rect = {
    x: Math.floor((canvas.width - w) / 2),
    y: Math.floor(canvas.height * ANCHOR_BACK_BRAND.yRatio),
    w,
    h,
  }
  blitScaledWithAlpha(canvas, logo, dest)
  return bitmapToPngBuffer(canvas)
}

async function placeCrest(panelPng: Buffer, crestPng: Buffer): Promise<Buffer> {
  const art = await prepareCrestStamp(crestPng)
  return placeCenteredStamp(panelPng, art, ANCHOR_CREST_CHEST)
}

/** Large centered client art with visible margins (cenário A). */
async function placeClientArtHero(panelPng: Buffer, crestPng: Buffer): Promise<Buffer> {
  const art = await prepareCrestStamp(crestPng)
  const canvas = bitmapFromPngBuffer(panelPng)
  const logo = bitmapFromPngBuffer(art)
  const maxW = Math.max(8, Math.floor(canvas.width * ANCHOR_CLIENT_ART_HERO.maxWidthRatio))
  const maxH = Math.max(8, Math.floor(canvas.height * ANCHOR_CLIENT_ART_HERO.maxHeightRatio))
  const scale = Math.min(maxW / logo.width, maxH / logo.height)
  const w = Math.max(1, Math.floor(logo.width * scale))
  const h = Math.max(1, Math.floor(logo.height * scale))
  const cx = Math.floor(canvas.width * ANCHOR_CLIENT_ART_HERO.centerXRatio)
  const cy = Math.floor(canvas.height * ANCHOR_CLIENT_ART_HERO.centerYRatio)
  const dest: Rect = {
    x: Math.max(0, cx - Math.floor(w / 2)),
    y: Math.max(0, cy - Math.floor(h / 2)),
    w,
    h,
  }
  blitScaledWithAlpha(canvas, logo, dest)
  return bitmapToPngBuffer(canvas)
}

async function composeFront(
  input: PanelComposerInput,
  plugins: ScenarioPlugins,
  background: string
): Promise<Buffer> {
  let panel: Buffer

  if (plugins.allOverPattern) {
    if (!input.patternPng?.length) {
      throw new Error('panel_composer: allOverPattern requires patternPng (Pattern Job output)')
    }
    panel = await coverFillPanel(input.patternPng, BODY_W, BODY_H, background)
  } else {
    panel = await solidPanel(BODY_W, BODY_H, background)
  }

  if (plugins.clientArtHero && input.clientCrestPng?.length) {
    panel = await placeClientArtHero(panel, input.clientCrestPng)
  } else if (plugins.clientCrest && input.clientCrestPng?.length) {
    panel = await placeCrest(panel, input.clientCrestPng)
  }

  if (plugins.frontTeamName && input.clientBrief?.clubName?.trim()) {
    const canvas = bitmapFromPngBuffer(panel)
    drawFrontTeamNameLarge(
      canvas,
      { x: 0, y: 0, w: BODY_W, h: BODY_H },
      input.clientBrief.clubName,
      input.palette,
      { stroke: plugins.frontTeamStroke }
    )
    panel = bitmapToPngBuffer(canvas)
  }

  if (plugins.printShopLogo) {
    panel = await placeBrandFront(panel, input.printShopLogoPng)
  }

  return panel
}

async function composeBack(
  input: PanelComposerInput,
  plugins: ScenarioPlugins,
  background: string
): Promise<Buffer> {
  // Default: clean back (no all-over behind number) — V2 checklist.
  const canvas = createBitmap(BODY_W, BODY_H, hexToRgb(background))
  const rect: Rect = { x: 0, y: 0, w: BODY_W, h: BODY_H }

  if (plugins.backTypography) {
    overlayBackBranding(canvas, rect, input.palette, input.prompt ?? '', input.clientBrief, {
      skipBaseFill: true,
      includeTypography: true,
      includeGraphics: false,
      style: input.style,
      includeTeamName: true,
    })
  }

  let panel = bitmapToPngBuffer(canvas)

  if (plugins.printShopLogo) {
    panel = await placeBrandBack(panel, input.printShopLogoPng)
  }

  return panel
}

async function composeSleeve(
  plugins: ScenarioPlugins,
  background: string,
  patternPng?: Buffer
): Promise<Buffer> {
  if (plugins.allOverPattern && patternPng?.length) {
    return coverFillPanel(patternPng, SLEEVE_W, SLEEVE_H, background)
  }
  return solidPanel(SLEEVE_W, SLEEVE_H, background)
}

/**
 * Compose 4 production panels from scenario plugins + assets.
 * No AI calls inside this function.
 */
export async function composePanelMold(input: PanelComposerInput): Promise<MatrizComposeResult> {
  if (!input.printShopLogoPng?.length) {
    throw new Error('composePanelMold: printShopLogoPng is required')
  }

  const scenario = resolveScenario({
    scenarioId: input.scenarioId,
    plugins: input.plugins,
    artLayout: input.artLayout,
    teamNamePlacement: input.teamNamePlacement,
  })
  const plugins = scenario.plugins
  const background = resolveBodyPanelBackground(input.palette)
  const enabled = resolveEnabledPanels(input.moldPanels)
  const panelPrintPngs: { key: MoldPanelKey; buffer: Buffer }[] = []

  for (const spec of enabled) {
    let buffer: Buffer
    switch (spec.key) {
      case 'painel_frente':
        buffer = await composeFront(input, plugins, background)
        break
      case 'painel_costas':
        buffer = await composeBack(input, plugins, background)
        break
      case 'manga_e':
      case 'manga_d':
        buffer = await composeSleeve(plugins, background, input.patternPng)
        break
      default:
        continue
    }
    panelPrintPngs.push({ key: spec.key, buffer })
  }

  return {
    previewPng: panelPrintPngs[0]?.buffer ?? Buffer.alloc(0),
    printPdf: null,
    panelPrintPngs,
  }
}

/** Lab helper: resolve plugins for a named scenario without composing. */
export function peekScenarioPlugins(
  scenarioId: string,
  overrides?: Partial<ScenarioPlugins>
): ScenarioPlugins {
  return mergePlugins(getScenario(scenarioId).plugins, overrides)
}
