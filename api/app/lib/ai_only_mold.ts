import sharp from 'sharp'
import { PRINT_DPI, resolveEnabledPanels, type MoldPanelKey } from '#lib/mold_template'
import type { BrandPalette } from '#models/art_generation'
import { resolveBodyPanelBackground } from '#lib/brand_palette'
import { cmToPx } from '#lib/rgba_bitmap'
import type { MatrizComposeOptions, MatrizComposeResult } from '#lib/matriz_composer'
import { applyPrintShopLogoToPanelPng } from '#lib/print_shop_logo_composer'
import { CLIENT_MOLD_CM } from '#lib/client_mold_layout'
import { ALL_OVER_FRONT_ART, isAllOverPattern } from '#lib/art_layout'

/**
 * Hardcoded print canvas (physical mold @ PRINT_DPI).
 * Post-process owns geometry; the motor only supplies artwork content.
 *
 * Calibrated via gabarito GAD + scripts/postprocess_lab.mjs (v07f, gen 118).
 * Lab reference: storage/postprocess-lab/v07f/
 * Pipeline: detect white panels → crop → resize → paste on primary + logo.
 * No pixel rewriting of the AI artwork. Back: uniform scale (no glyph stretch).
 * Sleeves: dominant horizontal ink band + cover fill.
 */
const BODY_W = cmToPx(CLIENT_MOLD_CM.front.w, PRINT_DPI)
const BODY_H = cmToPx(CLIENT_MOLD_CM.front.h, PRINT_DPI)
const SLEEVE_W = cmToPx(CLIENT_MOLD_CM.sleeve.w, PRINT_DPI)
const SLEEVE_H = cmToPx(CLIENT_MOLD_CM.sleeve.h, PRINT_DPI)

/** Front artwork — below chest logos; inset for armhole cutouts. */
const FRONT_ART_MAX_W_RATIO = 0.55
const FRONT_ART_MAX_H_RATIO = 0.42
const FRONT_ART_TOP_Y_RATIO = 0.38

/** Back typography — mold TIME→NOME span 0.182–0.811 (uniform scale, no glyph stretch). */
const BACK_ART_MAX_W_RATIO = 0.6
const BACK_ART_MAX_H_RATIO = 0.629
const BACK_ART_TOP_Y_RATIO = 0.182

/** Sleeve decorative strip — dominant band, cover to fill canvas. */
const SLEEVE_ART_MAX_W_RATIO = 1
const SLEEVE_ART_MAX_H_RATIO = 1
const SLEEVE_TARGET_ASPECT = SLEEVE_W / SLEEVE_H

/** Near-black gutter only — navy sleeve ink (~L30–40) must count as panel. */
const GUTTER_LUMA_MAX = 18
const MIN_PANEL_AREA_RATIO = 0.012
const BODY_MAX_ASPECT = 2.2
const SLEEVE_MIN_ASPECT = 2

/**
 * CONTRATO PÓS-MOTOR (IA-only híbrido):
 *
 * • Folha bruta: auditoria (ia-resposta-bruta / matriz).
 * • Painéis finais: canvas hardcoded 60×78 / 53×24 @ 300 DPI,
 *   fundo = cor primária, crop da IA redimensionado + logo local.
 */

type PanelBox = { x: number; y: number; w: number; h: number; area: number }

function luma(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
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

/**
 * Detect print rectangles on the black AI sheet.
 * Uses non-gutter pixels (white fill + colored ink) so full-bleed navy sleeves
 * still form a single panel. Picks 2 body + 2 sleeve boxes even if the motor
 * drew an extra landscape strip.
 */
async function detectWhitePanels(rawPng: Buffer): Promise<{
  front: PanelBox
  back: PanelBox
  sleeveL: PanelBox
  sleeveR: PanelBox
}> {
  const { data, info } = await sharp(rawPng)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const { width, height } = info
  const step = width > 1000 ? 2 : 1
  const gw = Math.ceil(width / step)
  const gh = Math.ceil(height / step)
  const visited = new Uint8Array(gw * gh)
  const boxes: PanelBox[] = []

  const isPanelPixel = (gx: number, gy: number) => {
    const x = Math.min(width - 1, gx * step)
    const y = Math.min(height - 1, gy * step)
    const i = (width * y + x) << 2
    if (data[i + 3] < 20) return false
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const L = luma(r, g, b)
    if (L > GUTTER_LUMA_MAX) return true
    // Dark but chromatic ink (navy / deep secondary) — not pure black gutter
    const maxc = Math.max(r, g, b)
    const minc = Math.min(r, g, b)
    return maxc - minc >= 18 && maxc >= 35
  }

  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const vi = gy * gw + gx
      if (visited[vi] || !isPanelPixel(gx, gy)) continue

      let minX = gx
      let maxX = gx
      let minY = gy
      let maxY = gy
      let count = 0
      const stack = [vi]
      visited[vi] = 1

      while (stack.length) {
        const cur = stack.pop()!
        const cx = cur % gw
        const cy = (cur / gw) | 0
        count++
        if (cx < minX) minX = cx
        if (cx > maxX) maxX = cx
        if (cy < minY) minY = cy
        if (cy > maxY) maxY = cy
        for (const [nx, ny] of [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ] as const) {
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue
          const ni = ny * gw + nx
          if (visited[ni] || !isPanelPixel(nx, ny)) continue
          visited[ni] = 1
          stack.push(ni)
        }
      }

      const x = minX * step
      const y = minY * step
      const w = Math.max(1, (maxX - minX + 1) * step)
      const h = Math.max(1, (maxY - minY + 1) * step)
      const area = w * h
      if (area < width * height * MIN_PANEL_AREA_RATIO || count < 80) continue
      boxes.push({ x, y, w, h, area })
    }
  }

  boxes.sort((a, b) => b.area - a.area)
  if (boxes.length < 4) {
    throw new Error(
      `AI sheet: expected ≥4 print panels, found ${boxes.length} (full-bleed ink may need darker gutter threshold)`
    )
  }

  const bodies = boxes
    .filter((b) => b.w / b.h < BODY_MAX_ASPECT)
    .slice(0, 2)
    .sort((a, b) => a.x - b.x)
  if (bodies.length < 2) {
    throw new Error(`AI sheet: expected 2 body panels, found ${bodies.length}`)
  }

  const bodyKeys = new Set(bodies.map((b) => `${b.x},${b.y},${b.w},${b.h}`))
  const landscapes = boxes.filter(
    (b) => !bodyKeys.has(`${b.x},${b.y},${b.w},${b.h}`) && b.w / b.h >= SLEEVE_MIN_ASPECT
  )

  let sleeves: PanelBox[] | null = null
  let bestScore = -Infinity
  for (let i = 0; i < landscapes.length; i++) {
    for (let j = i + 1; j < landscapes.length; j++) {
      const a = landscapes[i]!
      const b = landscapes[j]!
      const ya = a.y + a.h / 2
      const yb = b.y + b.h / 2
      const dy = Math.abs(ya - yb)
      if (dy > height * 0.12) continue
      const score = a.area + b.area - dy * 10
      if (score > bestScore) {
        bestScore = score
        sleeves = [a, b].sort((u, v) => u.x - v.x)
      }
    }
  }
  if (!sleeves && landscapes.length >= 2) {
    sleeves = [...landscapes].sort((a, b) => b.area - a.area).slice(0, 2).sort((a, b) => a.x - b.x)
  }
  if (!sleeves || sleeves.length < 2) {
    throw new Error(`AI sheet: expected 2 sleeve panels, found ${landscapes.length}`)
  }

  return {
    front: bodies[0]!,
    back: bodies[1]!,
    sleeveL: sleeves[0]!,
    sleeveR: sleeves[1]!,
  }
}

async function extractBox(rawPng: Buffer, box: PanelBox): Promise<Buffer> {
  const pad = 2
  const meta = await sharp(rawPng).metadata()
  const left = Math.max(0, box.x + pad)
  const top = Math.max(0, box.y + pad)
  const width = Math.min((meta.width ?? box.w) - left, box.w - pad * 2)
  const height = Math.min((meta.height ?? box.h) - top, box.h - pad * 2)
  return sharp(rawPng).extract({ left, top, width, height }).png().toBuffer()
}

/**
 * Only make dirty AI white match exact primary so the crop blends into the canvas.
 * Does not touch colored art pixels. No alpha punch. No trim.
 */
async function matchFillToPrimary(panelPng: Buffer, background: string): Promise<Buffer> {
  const bg = hexToRgb(background)
  const { data, info } = await sharp(panelPng)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const out = Buffer.from(data)
  for (let i = 0; i < out.length; i += 4) {
    const L = luma(out[i], out[i + 1], out[i + 2])
    if (L >= 230) {
      out[i] = bg.r
      out[i + 1] = bg.g
      out[i + 2] = bg.b
      out[i + 3] = 255
    }
  }
  return sharp(out, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png()
    .toBuffer()
}

type ArtPlacement = {
  maxWRatio: number
  maxHRatio: number
  /** Prefer topY when set (mold-aligned); else centerY. */
  topYRatio?: number
  centerYRatio?: number
  /** Soft-trim empty primary margins before scale (back / sleeves). */
  softTrim?: boolean
  /** Pick dominant horizontal ink band (sleeves with scrap islands). */
  pickDominantBand?: boolean
  /** Cover target box (sleeves — fill canvas, may crop overflow). */
  fitCover?: boolean
}

/**
 * When a sleeve panel has disconnected ink islands (vertical scraps + real strip),
 * keep the horizontal band closest to the physical sleeve aspect.
 */
async function extractDominantSleeveBand(panelPng: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(panelPng)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const w = info.width
  const h = info.height
  const col = new Array<number>(w).fill(0)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) << 2
      if (data[i + 3] < 20) continue
      if (luma(data[i], data[i + 1], data[i + 2]) < 220) col[x]++
    }
  }
  const minColInk = Math.max(2, Math.round(h * 0.02))
  const runs: { x0: number; x1: number }[] = []
  let inRun = false
  let start = 0
  for (let x = 0; x <= w; x++) {
    const on = x < w && col[x]! >= minColInk
    if (on && !inRun) {
      inRun = true
      start = x
    } else if (!on && inRun) {
      inRun = false
      runs.push({ x0: start, x1: x - 1 })
    }
  }
  if (!runs.length) return panelPng

  const mergeGap = Math.max(4, Math.round(w * 0.04))
  const merged: { x0: number; x1: number }[] = []
  for (const run of runs) {
    const prev = merged[merged.length - 1]
    if (prev && run.x0 - prev.x1 - 1 <= mergeGap) {
      prev.x1 = run.x1
    } else {
      merged.push({ ...run })
    }
  }

  let best: { left: number; top: number; width: number; height: number } | null = null
  let bestScore = -Infinity
  for (const run of merged) {
    let minY = h
    let maxY = 0
    let ink = 0
    for (let y = 0; y < h; y++) {
      for (let x = run.x0; x <= run.x1; x++) {
        const i = (y * w + x) << 2
        if (data[i + 3] < 20) continue
        if (luma(data[i], data[i + 1], data[i + 2]) >= 220) continue
        ink++
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
    if (ink < 80 || maxY < minY) continue
    const bw = run.x1 - run.x0 + 1
    const bh = maxY - minY + 1
    const aspect = bw / Math.max(1, bh)
    const aspectScore = 1 / (1 + Math.abs(Math.log(aspect / SLEEVE_TARGET_ASPECT)))
    const areaScore = ink / (w * h)
    const score = aspectScore * 2 + areaScore * 3 + (aspect >= 1.2 ? 0.5 : -1)
    if (score > bestScore) {
      bestScore = score
      best = { left: run.x0, top: minY, width: bw, height: bh }
    }
  }
  if (!best) return panelPng

  const padX = Math.max(2, Math.round(best.width * 0.02))
  const padY = Math.max(2, Math.round(best.height * 0.04))
  const left = Math.max(0, best.left - padX)
  const top = Math.max(0, best.top - padY)
  const width = Math.min(w - left, best.width + padX * 2)
  const height = Math.min(h - top, best.height + padY * 2)
  return sharp(panelPng).extract({ left, top, width, height }).png().toBuffer()
}

/** Crop from raw panel → match fill → resize → paste on solid primary. */
async function composeHardcodedPanel(params: {
  artPng: Buffer
  canvasW: number
  canvasH: number
  background: string
  placement: ArtPlacement
}): Promise<Buffer> {
  const { artPng, canvasW, canvasH, background, placement } = params
  let art = await matchFillToPrimary(artPng, background)
  if (placement.pickDominantBand) {
    art = await extractDominantSleeveBand(art)
  }
  if (placement.softTrim) {
    try {
      art = await sharp(art).trim({ threshold: 12, background }).png().toBuffer()
    } catch {
      // keep untrimmed
    }
  }

  const maxW = Math.max(1, Math.round(canvasW * placement.maxWRatio))
  const maxH = Math.max(1, Math.round(canvasH * placement.maxHRatio))
  const fitted = await sharp(art)
    .resize(maxW, maxH, {
      fit: placement.fitCover ? 'cover' : 'inside',
      kernel: 'lanczos3',
      withoutEnlargement: false,
      position: 'centre',
    })
    .png()
    .toBuffer()

  const fittedMeta = await sharp(fitted).metadata()
  const fittedW = fittedMeta.width ?? maxW
  const fittedH = fittedMeta.height ?? maxH
  const left = Math.max(0, Math.round((canvasW - fittedW) / 2))
  const top =
    placement.topYRatio != null
      ? Math.max(0, Math.round(canvasH * placement.topYRatio))
      : Math.max(0, Math.round(canvasH * (placement.centerYRatio ?? 0.5) - fittedH / 2))

  return sharp({
    create: {
      width: canvasW,
      height: canvasH,
      channels: 4,
      background,
    },
  })
    .composite([{ input: fitted, left, top }])
    .png()
    .toBuffer()
}

function placementForPanel(
  key: MoldPanelKey,
  artLayout?: string | null
): {
  canvasW: number
  canvasH: number
  placement: ArtPlacement
} | null {
  if (key === 'painel_frente') {
    const allOver = isAllOverPattern(artLayout)
    return {
      canvasW: BODY_W,
      canvasH: BODY_H,
      placement: allOver
        ? {
            maxWRatio: ALL_OVER_FRONT_ART.maxWRatio,
            maxHRatio: ALL_OVER_FRONT_ART.maxHRatio,
            topYRatio: ALL_OVER_FRONT_ART.topYRatio,
            softTrim: true,
            fitCover: true,
          }
        : {
            maxWRatio: FRONT_ART_MAX_W_RATIO,
            maxHRatio: FRONT_ART_MAX_H_RATIO,
            topYRatio: FRONT_ART_TOP_Y_RATIO,
          },
    }
  }
  if (key === 'painel_costas') {
    return {
      canvasW: BODY_W,
      canvasH: BODY_H,
      placement: {
        maxWRatio: BACK_ART_MAX_W_RATIO,
        maxHRatio: BACK_ART_MAX_H_RATIO,
        topYRatio: BACK_ART_TOP_Y_RATIO,
        softTrim: true,
      },
    }
  }
  if (key === 'manga_e' || key === 'manga_d') {
    return {
      canvasW: SLEEVE_W,
      canvasH: SLEEVE_H,
      placement: {
        maxWRatio: SLEEVE_ART_MAX_W_RATIO,
        maxHRatio: SLEEVE_ART_MAX_H_RATIO,
        centerYRatio: 0.5,
        softTrim: true,
        pickDominantBand: true,
        fitCover: true,
      },
    }
  }
  return null
}

function cropKeyForPanel(key: MoldPanelKey): 'front' | 'back' | 'sleeveL' | 'sleeveR' | null {
  switch (key) {
    case 'painel_frente':
      return 'front'
    case 'painel_costas':
      return 'back'
    case 'manga_e':
      return 'sleeveL'
    case 'manga_d':
      return 'sleeveR'
    default:
      return null
  }
}

/** Kept for callers that only need crops (tests / debug). */
export async function extractMotorPanelCrops(motorPng: Buffer): Promise<{
  front: Buffer
  back: Buffer
  sleeveL: Buffer
  sleeveR: Buffer
}> {
  const boxes = await detectWhitePanels(motorPng)
  return {
    front: await extractBox(motorPng, boxes.front),
    back: await extractBox(motorPng, boxes.back),
    sleeveL: await extractBox(motorPng, boxes.sleeveL),
    sleeveR: await extractBox(motorPng, boxes.sleeveR),
  }
}

export async function composeAiOnlyMotorMold(
  motorPng: Buffer,
  palette: BrandPalette,
  options: MatrizComposeOptions = {}
): Promise<MatrizComposeResult> {
  const enabled = resolveEnabledPanels(options.moldPanels)
  const boxes = await detectWhitePanels(motorPng)
  const crops = {
    front: await extractBox(motorPng, boxes.front),
    back: await extractBox(motorPng, boxes.back),
    sleeveL: await extractBox(motorPng, boxes.sleeveL),
    sleeveR: await extractBox(motorPng, boxes.sleeveR),
  }
  const background = resolveBodyPanelBackground(palette)
  const panelPrintPngs: { key: MoldPanelKey; buffer: Buffer }[] = []

  for (const spec of enabled) {
    const cropKey = cropKeyForPanel(spec.key)
    const target = placementForPanel(spec.key, options.artLayout)
    if (!cropKey || !target) continue

    let panelBuffer = await composeHardcodedPanel({
      artPng: crops[cropKey],
      canvasW: target.canvasW,
      canvasH: target.canvasH,
      background,
      placement: target.placement,
    })

    if (
      options.printShopLogoPng &&
      (spec.key === 'painel_frente' || spec.key === 'painel_costas')
    ) {
      panelBuffer = await applyPrintShopLogoToPanelPng(
        panelBuffer,
        spec.key === 'painel_frente' ? 'front' : 'back',
        options.printShopLogoPng
      )
    }

    panelPrintPngs.push({ key: spec.key, buffer: panelBuffer })
  }

  return {
    previewPng: motorPng,
    printPdf: null,
    panelPrintPngs,
  }
}
