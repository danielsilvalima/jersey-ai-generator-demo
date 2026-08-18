import { splitJerseyPanelArt, type JerseyPanelArt } from '#lib/art_panel_splitter'
import { drawBitmapText, measureBitmapText } from '#lib/bitmap_font'
import {
  drawSleevePattern,
  needsBackTypographyOverlay,
  overlayBackBranding,
  overlayFrontBranding,
} from '#lib/jersey_panel_decorator'
import { isAiOnlyJerseyArt } from '#lib/jersey_pipeline_mode'
import { composeAiOnlyMotorMold, extractMotorPanelCrops } from '#lib/ai_only_mold'
import { composeCleanStampMold } from '#lib/compose_clean_stamp_mold'
import {
  MOLD_PREVIEW,
  PRINT_DPI,
  resolveEnabledPanels,
  type MoldPanelKey,
  type MoldPanelSpec,
  type MoldPanelsConfig,
} from '#lib/mold_template'
import { upscalePanelToPrintDpi } from '#lib/mold_pdf_exporter'
import { MOLD_PX_PER_CM } from '#lib/client_mold_layout'
import { fitPanelCover } from '#lib/panel_content_fitter'
import {
  applyPrintShopLogoToPanelPng,
  overlayPrintShopLogoOnBodyPanel,
  preparePrintShopLogoBitmap,
} from '#lib/print_shop_logo_composer'
import type { ClientBrief } from '#lib/prompt_builder'
import type { BrandPalette } from '#models/art_generation'
import { resolveAccentColor, resolveBodyPanelBackground } from '#lib/brand_palette'
import {
  bitmapFromPngBuffer,
  bitmapToPngBuffer,
  blitScaledWithAlpha,
  cmToPx,
  createBitmap,
  fillRect,
  hexToRgb,
  innerRect,
  type Rect,
  type RgbaBitmap,
} from '#lib/rgba_bitmap'

export type KitOverlayMode = 'none' | 'typography' | 'graphics' | 'full'

export type MatrizComposeOptions = {
  prompt?: string
  clientBrief?: ClientBrief
  style?: string
  moldPanels?: MoldPanelsConfig
  /** full = tipografia + gráficos do prompt; typography = só número/nome; none = só arte IA */
  kitOverlay?: KitOverlayMode
  /** Quando true, recorta folha 4 painéis (frente, costas, mangas) da saída IA */
  fourPanelLayout?: boolean
  /** Preview sem faixa "SUBLIMAÇÃO TOTAL" (modo referência + IA) */
  compactPreview?: boolean
  /** Logo da estamparia — overlay local frente (peito direito) e costas (acima do time) */
  printShopLogoPng?: Buffer
  /** crest_centered | all_over_pattern — altera placement da frente no IA-only */
  artLayout?: string
  /** Brasão/referência do cliente — composição clean-stamp (fundo limpo + selos) */
  referencePng?: Buffer
  /** front | back | both */
  teamNamePlacement?: string
  /** @deprecated use kitOverlay */
  programmaticKit?: boolean
}

function resolveKitOverlay(options: MatrizComposeOptions): KitOverlayMode {
  if (options.kitOverlay) return options.kitOverlay
  if (options.programmaticKit === false) return 'none'
  return 'full'
}

function overlayFlags(mode: KitOverlayMode): { includeTypography: boolean; includeGraphics: boolean } {
  switch (mode) {
    case 'none':
      return { includeTypography: false, includeGraphics: false }
    case 'typography':
      return { includeTypography: true, includeGraphics: false }
    case 'graphics':
      return { includeTypography: false, includeGraphics: true }
    case 'full':
      return { includeTypography: true, includeGraphics: true }
  }
}

export type MatrizComposeResult = {
  previewPng: Buffer
  /** PDF desativado — pacote usa só PNG dos painéis. */
  printPdf: Buffer | null
  panelPrintPngs: { key: MoldPanelKey; buffer: Buffer }[]
}

const TITLE_BG = { r: 218, g: 165, b: 32 }
const TITLE_FG = { r: 20, g: 20, b: 24 }
const LABEL_COLOR = { r: 255, g: 255, b: 255 }
const BORDER = { r: 255, g: 255, b: 255 }

function drawTitleBanner(canvas: RgbaBitmap) {
  const title = 'SUBLIMACAO TOTAL'
  const scale = 3
  const textW = measureBitmapText(title, scale)
  const barH = 56
  const barX = Math.floor((canvas.width - textW - 48) / 2)
  fillRect(canvas, { x: barX, y: 16, w: textW + 48, h: barH }, TITLE_BG)
  drawBitmapText(canvas, title, barX + 24, 28, scale, TITLE_FG)
}

function drawPanelLabel(canvas: RgbaBitmap, text: string, panel: Rect) {
  const scale = 2
  const textW = measureBitmapText(text, scale)
  const labelX = panel.x + Math.floor((panel.w - textW) / 2)
  drawBitmapText(canvas, text, labelX, panel.y - 28, scale, LABEL_COLOR)
}

function drawPanelBorder(canvas: RgbaBitmap, panel: Rect) {
  fillRect(canvas, { x: panel.x, y: panel.y, w: panel.w, h: 2 }, BORDER)
  fillRect(canvas, { x: panel.x, y: panel.y + panel.h - 2, w: panel.w, h: 2 }, BORDER)
  fillRect(canvas, { x: panel.x, y: panel.y, w: 2, h: panel.h }, BORDER)
  fillRect(canvas, { x: panel.x + panel.w - 2, y: panel.y, w: 2, h: panel.h }, BORDER)
}

function drawBleedMarks(canvas: RgbaBitmap, panel: Rect) {
  const b = MOLD_PREVIEW.bleedPx
  const marks = [
    { x: panel.x - b, y: panel.y - b },
    { x: panel.x + panel.w + b, y: panel.y - b },
    { x: panel.x - b, y: panel.y + panel.h + b },
    { x: panel.x + panel.w + b, y: panel.y + panel.h + b },
  ]
  for (const m of marks) {
    fillRect(canvas, { x: m.x - 2, y: m.y - 2, w: 5, h: 5 }, { r: 255, g: 60, b: 60 })
  }
}

function drawSleevePanelTapered(canvas: RgbaBitmap, panel: Rect, color: { r: number; g: number; b: number }) {
  const topInset = Math.floor(panel.w * 0.08)
  for (let y = 0; y < panel.h; y++) {
    const t = y / Math.max(1, panel.h - 1)
    const inset = Math.floor(topInset * (1 - t))
    for (let x = panel.x + inset; x <= panel.x + panel.w - inset; x++) {
      const idx = (canvas.width * (panel.y + y) + x) << 2
      canvas.data[idx] = color.r
      canvas.data[idx + 1] = color.g
      canvas.data[idx + 2] = color.b
      canvas.data[idx + 3] = 255
    }
  }
}

function paintBodyPanel(
  canvas: RgbaBitmap,
  inner: Rect,
  palette: BrandPalette,
  side: 'front' | 'back',
  art: JerseyPanelArt | null,
  prompt: string,
  brief: ClientBrief | undefined,
  kitOverlay: KitOverlayMode,
  style?: string,
  printShopLogo?: RgbaBitmap | null
) {
  // [LOCAL-OFF] isAiOnlyJerseyArt(): não descarta arte IA das costas nem aplica overlay TTF local.
  // const skipBackArt = side === 'back' && needsBackTypographyOverlay(prompt, brief)
  const skipBackArt = !isAiOnlyJerseyArt() && side === 'back' && needsBackTypographyOverlay(prompt, brief)
  const bodyBg = resolveBodyPanelBackground(palette)
  fillRect(canvas, inner, hexToRgb(bodyBg))

  const slice = side === 'front' ? art?.front : art?.back
  if (slice && !skipBackArt) {
    // Front slice already includes inset from fitBodyPanelCover — blit 1:1 to avoid re-stretching.
    blitScaledWithAlpha(canvas, slice, inner)
  }

  const flags = overlayFlags(kitOverlay)
  // [LOCAL-OFF] forceBackTypography aplicava overlay mesmo com kitOverlay 'none'.
  // const forceBackTypography = side === 'back' && needsBackTypographyOverlay(prompt, brief)
  const forceBackTypography =
    !isAiOnlyJerseyArt() && side === 'back' && needsBackTypographyOverlay(prompt, brief)
  const includeTypography = flags.includeTypography || forceBackTypography
  const includeGraphics = flags.includeGraphics

  // [LOCAL-OFF] Overlay programático (tipografia/gráficos locais) — desativado em modo IA-only.
  if (!isAiOnlyJerseyArt() && (includeTypography || includeGraphics)) {
    if (side === 'front') {
      overlayFrontBranding(canvas, inner, palette, prompt, brief, {
        skipBaseFill: true,
        includeTypography: flags.includeTypography,
        includeGraphics,
      })
    } else {
      overlayBackBranding(canvas, inner, palette, prompt, brief, {
        skipBaseFill: true,
        includeTypography,
        includeGraphics: forceBackTypography ? false : includeGraphics,
        style,
      })
    }
  }

  if (printShopLogo && (side === 'front' || side === 'back')) {
    overlayPrintShopLogoOnBodyPanel(canvas, inner, side, printShopLogo)
  }
}

function paintSleevePanel(
  canvas: RgbaBitmap,
  inner: Rect,
  palette: BrandPalette,
  art: JerseyPanelArt | null,
  side: 'left' | 'right',
  kitOverlay: KitOverlayMode
) {
  const body = hexToRgb(palette.primaria)
  const slice = side === 'left' ? art?.sleeveL : art?.sleeveR

  // [LOCAL-OFF] Prévia IA-only: só blit do painel gerado pela IA (sem formato tapered local).
  if (isAiOnlyJerseyArt()) {
    fillRect(canvas, inner, body)
    if (slice) {
      blitScaledWithAlpha(canvas, slice, inner)
    }
    return
  }

  drawSleevePanelTapered(canvas, inner, body)

  if (slice) {
    blitScaledWithAlpha(canvas, slice, inner)
  }

  if (kitOverlay !== 'none' && !isAiOnlyJerseyArt()) {
    drawSleevePattern(canvas, inner, palette)
  }
}

function paintShortsPanel(canvas: RgbaBitmap, inner: Rect, palette: BrandPalette, art: JerseyPanelArt | null) {
  fillRect(canvas, inner, hexToRgb(palette.primaria))
  if (art?.front) {
    blitScaledWithAlpha(canvas, art.front, inner)
  }
  const stripeH = Math.max(8, Math.floor(inner.h * 0.06))
  fillRect(
    canvas,
    { x: inner.x, y: inner.y + inner.h - stripeH, w: inner.w, h: stripeH },
    hexToRgb(resolveAccentColor(palette))
  )
}

function paintGolaPanel(canvas: RgbaBitmap, inner: Rect, palette: BrandPalette, art: JerseyPanelArt | null) {
  fillRect(canvas, inner, hexToRgb(palette.primaria))
  if (art?.front) {
    const band: Rect = {
      x: inner.x + Math.floor(inner.w * 0.15),
      y: inner.y + Math.floor(inner.h * 0.2),
      w: Math.floor(inner.w * 0.7),
      h: Math.max(1, Math.floor(inner.h * 0.6)),
    }
    blitScaledWithAlpha(canvas, art.front, band)
  }
  const ribH = Math.max(2, Math.floor(inner.h * 0.25))
  fillRect(
    canvas,
    { x: inner.x, y: inner.y + inner.h - ribH, w: inner.w, h: ribH },
    hexToRgb(palette.secundaria)
  )
}

function renderSinglePanelBitmap(
  spec: MoldPanelSpec,
  palette: BrandPalette,
  art: JerseyPanelArt | null,
  prompt: string,
  brief: ClientBrief | undefined,
  kitOverlay: KitOverlayMode,
  width: number,
  height: number,
  style?: string
): RgbaBitmap {
  const canvas = createBitmap(width, height, hexToRgb(palette.primaria))
  const inner: Rect = { x: 0, y: 0, w: width, h: height }

  switch (spec.key) {
    case 'painel_frente':
      paintBodyPanel(canvas, inner, palette, 'front', art, prompt, brief, kitOverlay, style)
      break
    case 'painel_costas':
      paintBodyPanel(canvas, inner, palette, 'back', art, prompt, brief, kitOverlay, style)
      break
    case 'painel_gola':
      paintGolaPanel(canvas, inner, palette, art)
      break
    case 'manga_e':
      paintSleevePanel(canvas, inner, palette, art, 'left', kitOverlay)
      break
    case 'manga_d':
      paintSleevePanel(canvas, inner, palette, art, 'right', kitOverlay)
      break
    case 'calcao_f':
    case 'calcao_c':
      paintShortsPanel(canvas, inner, palette, art)
      break
  }

  return canvas
}

function composePreviewSheet(
  enabled: MoldPanelSpec[],
  palette: BrandPalette,
  art: JerseyPanelArt | null,
  prompt: string,
  brief: ClientBrief | undefined,
  kitOverlay: KitOverlayMode,
  compactPreview = false,
  style?: string,
  printShopLogo?: RgbaBitmap | null
): RgbaBitmap {
  const canvas = createBitmap(
    MOLD_PREVIEW.width,
    MOLD_PREVIEW.height,
    compactPreview ? { r: 0, g: 0, b: 0 } : MOLD_PREVIEW.bg
  )
  if (!compactPreview) {
    drawTitleBanner(canvas)
  }

  for (const spec of enabled) {
    const inner = innerRect(spec.previewRect, MOLD_PREVIEW.pad)

    switch (spec.key) {
      case 'painel_frente':
        paintBodyPanel(canvas, inner, palette, 'front', art, prompt, brief, kitOverlay, style, printShopLogo)
        break
      case 'painel_costas':
        paintBodyPanel(canvas, inner, palette, 'back', art, prompt, brief, kitOverlay, style, printShopLogo)
        break
      case 'manga_e':
        paintSleevePanel(canvas, inner, palette, art, 'left', kitOverlay)
        break
      case 'manga_d':
        paintSleevePanel(canvas, inner, palette, art, 'right', kitOverlay)
        break
      case 'calcao_f':
      case 'calcao_c':
        paintShortsPanel(canvas, inner, palette, art)
        break
    }

    drawPanelLabel(canvas, spec.label, spec.previewRect)
    drawPanelBorder(canvas, spec.previewRect)
    drawBleedMarks(canvas, spec.previewRect)
  }

  return canvas
}

/**
 * Engine principal: molde 2D de sublimação (preview + PDF 300 DPI por painel).
 * Para folhas IA: detecta blocos de conteúdo (ignora preto) e aplica cover em cada retângulo.
 */
export async function composeSublimationMold(
  artPngBuffer: Buffer | null,
  palette: BrandPalette,
  options: MatrizComposeOptions = {}
): Promise<MatrizComposeResult> {
  // Gabarito: fundo limpo + brasão + logo marca (peito) + tipografia/logo (costas).
  // Preferido quando há referência do cliente e logo da estamparia.
  if (options.printShopLogoPng?.length && options.referencePng?.length) {
    let frontAiPng: Buffer | undefined
    let backAiPng: Buffer | undefined
    let sleeveLPng: Buffer | undefined
    let sleeveRPng: Buffer | undefined
    if (artPngBuffer && artPngBuffer.length > 0) {
      try {
        const crops = await extractMotorPanelCrops(artPngBuffer)
        frontAiPng = crops.front
        backAiPng = crops.back
        sleeveLPng = crops.sleeveL
        sleeveRPng = crops.sleeveR
      } catch {
        // Mangas/corpo ficam sólidos / só selos.
      }
    }
    return composeCleanStampMold({
      palette,
      printShopLogoPng: options.printShopLogoPng,
      referencePng: options.referencePng,
      prompt: options.prompt,
      clientBrief: options.clientBrief,
      style: options.style,
      moldPanels: options.moldPanels,
      frontAiPng,
      backAiPng,
      sleeveLPng,
      sleeveRPng,
      teamNamePlacement: options.teamNamePlacement,
    })
  }

  if (isAiOnlyJerseyArt() && artPngBuffer && artPngBuffer.length > 0) {
    return composeAiOnlyMotorMold(artPngBuffer, palette, options)
  }

  const prompt = options.prompt ?? ''
  const brief = options.clientBrief
  const style = options.style
  const enabled = resolveEnabledPanels(options.moldPanels)
  const fillHex = resolveBodyPanelBackground(palette)

  let art: JerseyPanelArt | null = null
  if (artPngBuffer && artPngBuffer.length > 0) {
    try {
      const raw = bitmapFromPngBuffer(artPngBuffer)
      const { splitAiSheetByContent, fitAllPanelsCover } = await import('#lib/panel_content_fitter')
      const detected = options.fourPanelLayout ? splitAiSheetByContent(raw) : null
      const split =
        detected ??
        splitJerseyPanelArt(raw, {
          layout: options.fourPanelLayout ? 'four_panel' : 'auto',
        })

      // Force exact panel aspect (cover) so UI rectangles are fully filled.
      art = await fitAllPanelsCover(
        split,
        {
          front: {
            w: Math.round((enabled.find((p) => p.key === 'painel_frente')?.cmWidth ?? 60) * MOLD_PX_PER_CM),
            h: Math.round((enabled.find((p) => p.key === 'painel_frente')?.cmHeight ?? 78) * MOLD_PX_PER_CM),
          },
          back: {
            w: Math.round((enabled.find((p) => p.key === 'painel_costas')?.cmWidth ?? 60) * MOLD_PX_PER_CM),
            h: Math.round((enabled.find((p) => p.key === 'painel_costas')?.cmHeight ?? 78) * MOLD_PX_PER_CM),
          },
          sleeve: {
            w: Math.round((enabled.find((p) => p.key === 'manga_e')?.cmWidth ?? 53) * MOLD_PX_PER_CM),
            h: Math.round((enabled.find((p) => p.key === 'manga_e')?.cmHeight ?? 24) * MOLD_PX_PER_CM),
          },
        },
        palette
      )
    } catch {
      art = null
    }
  }

  const kitOverlay = resolveKitOverlay(options)
  const printShopLogoBitmap = options.printShopLogoPng
    ? await preparePrintShopLogoBitmap(options.printShopLogoPng)
    : null

  // IA-only: prévia = folha bruta do motor (sem remontar painéis).
  const previewPng =
    isAiOnlyJerseyArt() && artPngBuffer && artPngBuffer.length > 0
      ? artPngBuffer
      : bitmapToPngBuffer(
          composePreviewSheet(
            enabled,
            palette,
            art,
            prompt,
            brief,
            kitOverlay,
            options.compactPreview === true,
            style,
            printShopLogoBitmap
          )
        )

  const panelPrintPngs: { key: MoldPanelKey; buffer: Buffer }[] = []

  for (const spec of enabled) {
    const w = cmToPx(spec.cmWidth, PRINT_DPI)
    const h = cmToPx(spec.cmHeight, PRINT_DPI)

    // Prefer already cover-fitted slices → resize cover again to print DPI size.
    let panelBuffer: Buffer | null = null
    const slice =
      spec.key === 'painel_frente'
        ? art?.front
        : spec.key === 'painel_costas'
          ? art?.back
          : spec.key === 'manga_e'
            ? art?.sleeveL
            : spec.key === 'manga_d'
              ? art?.sleeveR
              : null

    if (slice && (spec.key === 'painel_frente' || spec.key === 'painel_costas' || spec.key === 'manga_e' || spec.key === 'manga_d')) {
      const useRenderedPanel =
        spec.key === 'painel_frente' ||
        (spec.key === 'painel_costas' && needsBackTypographyOverlay(prompt, brief ?? undefined))

      if (useRenderedPanel) {
        const panelBitmap = renderSinglePanelBitmap(
          spec,
          palette,
          art,
          prompt,
          brief,
          kitOverlay,
          w,
          h,
          style
        )
        panelBuffer = bitmapToPngBuffer(panelBitmap)
      } else {
        const fitted = await fitPanelCover(slice, w, h, fillHex)
        panelBuffer = bitmapToPngBuffer(fitted)
      }
    } else {
      const panelBitmap = renderSinglePanelBitmap(
        spec,
        palette,
        art,
        prompt,
        brief,
        kitOverlay,
        w,
        h,
        style
      )
      panelBuffer = bitmapToPngBuffer(panelBitmap)
    }

    if (
      panelBuffer &&
      options.printShopLogoPng &&
      (spec.key === 'painel_frente' || spec.key === 'painel_costas')
    ) {
      panelBuffer = await applyPrintShopLogoToPanelPng(
        panelBuffer,
        spec.key === 'painel_frente' ? 'front' : 'back',
        options.printShopLogoPng
      )
    }

    if (!panelBuffer) continue

    const upscaled = await upscalePanelToPrintDpi(panelBuffer, spec, PRINT_DPI)
    panelPrintPngs.push({ key: spec.key, buffer: upscaled })
  }

  return { previewPng, printPdf: null, panelPrintPngs }
}

/** @deprecated use composeSublimationMold */
export async function composeMatrizPng(
  artPngBuffer: Buffer | null,
  palette: BrandPalette,
  options: MatrizComposeOptions = {}
): Promise<Buffer> {
  const result = await composeSublimationMold(artPngBuffer, palette, options)
  return result.previewPng
}
