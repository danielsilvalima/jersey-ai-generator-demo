import sharp from 'sharp'
import type { JerseyPanelArt, RgbaBitmap } from '#lib/art_panel_splitter'
import { BODY_PANEL_ART_INSET_RATIO } from '#lib/front_panel_from_reference'
import {
  GAD_FRONT_ART_INSET_RATIO,
  GAD_FRONT_ART_MAX_COVER_RATIO,
  GAD_FRONT_REFERENCE_CENTER_Y_RATIO,
} from '#lib/jersey_ai_prompt'
import { isAiOnlyJerseyArt } from '#lib/jersey_pipeline_mode'
import {
  harmonizePanelBackgroundToPrimary,
  transparentizeReferenceArtBackground,
} from '#lib/reference_background_normalize'
import type { BrandPalette } from '#models/art_generation'
import { resolveBodyPanelBackground } from '#lib/brand_palette'
import {
  bitmapFromPngBuffer,
  bitmapToPngBuffer,
  blitScaledWithAlpha,
  createBitmap,
  hexToRgb,
} from '#lib/rgba_bitmap'

type ContentBox = { x: number; y: number; w: number; h: number; area: number }

const BLACK_LUMA_MAX = 28
const MIN_CONTENT_AREA_RATIO = 0.004

function isContentPixel(data: Buffer | Uint8Array, idx: number): boolean {
  const a = data[idx + 3]
  if (a < 20) return false
  const r = data[idx]
  const g = data[idx + 1]
  const b = data[idx + 2]
  const luma = 0.299 * r + 0.587 * g + 0.114 * b
  return luma > BLACK_LUMA_MAX
}

export function detectContentBoxes(art: RgbaBitmap, maxBoxes = 8): ContentBox[] {
  const step = art.width > 1200 ? 2 : 1
  const gw = Math.ceil(art.width / step)
  const gh = Math.ceil(art.height / step)
  const visited = new Uint8Array(gw * gh)
  const boxes: ContentBox[] = []
  const minArea = art.width * art.height * MIN_CONTENT_AREA_RATIO

  const at = (gx: number, gy: number) => {
    const x = Math.min(art.width - 1, gx * step)
    const y = Math.min(art.height - 1, gy * step)
    const idx = (art.width * y + x) << 2
    return isContentPixel(art.data, idx)
  }

  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const vi = gy * gw + gx
      if (visited[vi] || !at(gx, gy)) continue

      let minX = gx
      let maxX = gx
      let minY = gy
      let maxY = gy
      let count = 0
      const stack: number[] = [vi]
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
          if (visited[ni] || !at(nx, ny)) continue
          visited[ni] = 1
          stack.push(ni)
        }
      }

      const x = minX * step
      const y = minY * step
      const w = Math.max(1, (maxX - minX + 1) * step)
      const h = Math.max(1, (maxY - minY + 1) * step)
      const area = w * h
      if (area < minArea || count < 40) continue
      boxes.push({ x, y, w, h, area })
    }
  }

  boxes.sort((a, b) => b.area - a.area)
  return boxes.slice(0, maxBoxes)
}

function cropBox(art: RgbaBitmap, box: ContentBox): RgbaBitmap {
  const x0 = Math.max(0, Math.min(art.width - 1, box.x))
  const y0 = Math.max(0, Math.min(art.height - 1, box.y))
  const w = Math.max(1, Math.min(art.width - x0, box.w))
  const h = Math.max(1, Math.min(art.height - y0, box.h))
  const out = createBitmap(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sIdx = (art.width * (y0 + y) + (x0 + x)) << 2
      const dIdx = (w * y + x) << 2
      out.data[dIdx] = art.data[sIdx]
      out.data[dIdx + 1] = art.data[sIdx + 1]
      out.data[dIdx + 2] = art.data[sIdx + 2]
      out.data[dIdx + 3] = art.data[sIdx + 3]
    }
  }
  return out
}

/** Encolhe caixa de conteúdo para não incluir gutter preto entre painéis na folha IA. */
function insetContentBox(box: ContentBox, art: RgbaBitmap): ContentBox {
  const px = Math.min(4, Math.floor(Math.min(box.w, box.h) * 0.008))
  if (px <= 0) return box
  const x = Math.min(box.x + px, art.width - 1)
  const y = Math.min(box.y + px, art.height - 1)
  const w = Math.max(1, Math.min(box.w - px * 2, art.width - x))
  const h = Math.max(1, Math.min(box.h - px * 2, art.height - y))
  return { x, y, w, h, area: w * h }
}

function rowDarkRatio(panel: RgbaBitmap, y: number): number {
  let dark = 0
  for (let x = 0; x < panel.width; x++) {
    const idx = (panel.width * y + x) << 2
    const a = panel.data[idx + 3]
    if (a < 20) {
      dark++
      continue
    }
    const luma = 0.299 * panel.data[idx] + 0.587 * panel.data[idx + 1] + 0.114 * panel.data[idx + 2]
    if (luma <= BLACK_LUMA_MAX) dark++
  }
  return dark / Math.max(1, panel.width)
}

/** Remove faixas pretas do topo/base causadas pelo gutter da folha (só crop, sem repintar). */
export function trimSheetGutterRows(panel: RgbaBitmap, maxRows = 8): RgbaBitmap {
  let top = 0
  while (top < maxRows && top < panel.height - 2 && rowDarkRatio(panel, top) > 0.9) {
    top++
  }

  let bottom = 0
  while (
    bottom < maxRows &&
    bottom < panel.height - top - 2 &&
    rowDarkRatio(panel, panel.height - 1 - bottom) > 0.9
  ) {
    bottom++
  }

  if (top === 0 && bottom === 0) return panel

  return cropBox(panel, {
    x: 0,
    y: top,
    w: panel.width,
    h: Math.max(1, panel.height - top - bottom),
    area: panel.width * Math.max(1, panel.height - top - bottom),
  })
}

function boxCenter(box: ContentBox) {
  return { cx: box.x + box.w / 2, cy: box.y + box.h / 2 }
}

function findVerticalGutterX(art: RgbaBitmap, row: ContentBox, hintX: number): number {
  const searchFrom = Math.max(row.x, hintX - Math.floor(row.w * 0.18))
  const searchTo = Math.min(row.x + row.w - 1, hintX + Math.floor(row.w * 0.18))
  let bestX = hintX
  let bestDark = -1

  for (let x = searchFrom; x <= searchTo; x++) {
    let dark = 0
    for (let y = row.y; y < row.y + row.h; y++) {
      const idx = (art.width * y + x) << 2
      const a = art.data[idx + 3]
      if (a < 20) {
        dark++
        continue
      }
      const luma = 0.299 * art.data[idx] + 0.587 * art.data[idx + 1] + 0.114 * art.data[idx + 2]
      if (luma <= BLACK_LUMA_MAX) dark++
    }
    if (dark > bestDark) {
      bestDark = dark
      bestX = x
    }
  }

  return bestX
}

function splitMergedTopRow(
  art: RgbaBitmap,
  bodyRow: ContentBox,
  sleeves: ContentBox[]
): JerseyPanelArt | null {
  if (sleeves.length < 2) return null

  const orderedSleeves = [...sleeves].sort((a, b) => a.x - b.x)
  const splitX = findVerticalGutterX(art, bodyRow, bodyRow.x + Math.floor(bodyRow.w / 2))

  const frontBox: ContentBox = {
    x: bodyRow.x,
    y: bodyRow.y,
    w: Math.max(1, splitX - bodyRow.x),
    h: bodyRow.h,
    area: 0,
  }
  const backBox: ContentBox = {
    x: splitX,
    y: bodyRow.y,
    w: Math.max(1, bodyRow.x + bodyRow.w - splitX),
    h: bodyRow.h,
    area: 0,
  }

  return {
    front: cropBox(art, frontBox),
    back: cropBox(art, backBox),
    sleeveL: cropBox(art, orderedSleeves[0]),
    sleeveR: cropBox(art, orderedSleeves[1]),
  }
}

/**
 * Grade 2×2 da API: frente|costas em cima, mangas embaixo.
 * Recorta pelos blobs detectados; se a linha de cima vier fundida, divide no gutter vertical.
 */
export function split2x2SheetByContent(art: RgbaBitmap): JerseyPanelArt | null {
  const boxes = detectContentBoxes(art, 6)
  const minPanel = art.width * art.height * 0.03
  const panels = boxes.filter((b) => b.area >= minPanel)
  if (panels.length < 3) return null

  const bodyRow = panels.find((b) => b.area >= art.width * art.height * 0.2) ?? null
  const sleeves = panels.filter((b) => b !== bodyRow && b.area >= minPanel).sort((a, b) => a.x - b.x)

  if (bodyRow && sleeves.length >= 2) {
    const mergedTop = splitMergedTopRow(art, bodyRow, sleeves)
    if (mergedTop) return mergedTop
  }

  if (panels.length < 4) return null

  const withC = panels.slice(0, 4).map((box) => ({ box, ...boxCenter(box) }))
  const byCy = [...withC].sort((a, b) => a.cy - b.cy)

  let splitY = art.height / 2
  let bestGap = 0
  for (let i = 0; i < byCy.length - 1; i++) {
    const gap = byCy[i + 1].cy - byCy[i].cy
    if (gap > bestGap) {
      bestGap = gap
      splitY = (byCy[i].cy + byCy[i + 1].cy) / 2
    }
  }

  const top = withC.filter((b) => b.cy < splitY).sort((a, b) => a.cx - b.cx)
  const bottom = withC.filter((b) => b.cy >= splitY).sort((a, b) => a.cx - b.cx)
  if (top.length !== 2 || bottom.length !== 2) return null

  return {
    front: cropBox(art, top[0].box),
    back: cropBox(art, top[1].box),
    sleeveL: cropBox(art, bottom[0].box),
    sleeveR: cropBox(art, bottom[1].box),
  }
}

function aspect(box: ContentBox): number {
  return box.w / Math.max(1, box.h)
}

export function splitAiSheetByContent(
  art: RgbaBitmap,
  options: { insetGutter?: boolean } = {}
): JerseyPanelArt | null {
  const insetGutter = options.insetGutter !== false
  const shrink = (box: ContentBox) => (insetGutter ? insetContentBox(box, art) : box)
  const boxes = detectContentBoxes(art, 10)
  if (boxes.length < 2) return null

  const portraits = boxes.filter((b) => aspect(b) < 0.95).sort((a, b) => a.x - b.x)
  const landscapes = boxes.filter((b) => aspect(b) >= 0.95).sort((a, b) => a.y - b.y || a.x - b.x)

  let frontBox: ContentBox
  let backBox: ContentBox

  if (portraits.length >= 2) {
    frontBox = portraits[0]
    backBox = portraits[1]
  } else if (portraits.length === 1 && boxes.length >= 2) {
    frontBox = portraits[0]
    backBox = boxes.find((b) => b !== frontBox) ?? boxes[1]
  } else {
    const top2 = [...boxes].sort((a, b) => a.x - b.x).slice(0, 2)
    if (top2.length < 2) return null
    frontBox = top2[0]
    backBox = top2[1]
  }

  const sleeveLBox = landscapes[0] ?? null
  const sleeveRBox = landscapes[1] ?? landscapes[0] ?? null

  const front = cropBox(art, shrink(frontBox))
  const back = cropBox(art, shrink(backBox))

  let sleeveL: RgbaBitmap
  let sleeveR: RgbaBitmap

  if (sleeveLBox) {
    sleeveL = cropBox(art, shrink(sleeveLBox))
  } else {
    const bandH = Math.max(1, Math.floor(front.height * 0.28))
    sleeveL = cropBox(front, {
      x: 0,
      y: Math.floor(front.height * 0.12),
      w: front.width,
      h: bandH,
      area: front.width * bandH,
    })
  }

  if (sleeveRBox) {
    sleeveR = cropBox(art, shrink(sleeveRBox))
  } else if (sleeveLBox) {
    sleeveR = cropBox(art, shrink(sleeveLBox))
  } else {
    const bandH = Math.max(1, Math.floor(front.height * 0.28))
    sleeveR = cropBox(front, {
      x: 0,
      y: Math.floor(front.height * 0.12),
      w: front.width,
      h: bandH,
      area: front.width * bandH,
    })
  }

  return { front, back, sleeveL, sleeveR }
}

export async function fitPanelCover(
  panel: RgbaBitmap,
  width: number,
  height: number,
  fillHex: string
): Promise<RgbaBitmap> {
  const bg = hexToRgb(fillHex)
  let input = bitmapToPngBuffer(panel)

  try {
    input = await sharp(input)
      .flatten({ background: { r: bg.r, g: bg.g, b: bg.b, alpha: 1 } })
      .trim({
        threshold: 18,
        background: { r: 0, g: 0, b: 0, alpha: 1 },
      })
      .png()
      .toBuffer()
  } catch {
    // no trim edge
  }

  const covered = await sharp(input)
    .resize(width, height, {
      fit: 'cover',
      position: 'centre',
      background: fillHex,
    })
    .png()
    .toBuffer()

  return bitmapFromPngBuffer(covered)
}

/** Arte inteira visível, fundo único (sem segunda cor de margem). */
export async function fitPanelContain(
  panel: RgbaBitmap,
  width: number,
  height: number,
  fillHex: string
): Promise<RgbaBitmap> {
  let input = bitmapToPngBuffer(panel)

  try {
    input = await sharp(input)
      .flatten({ background: fillHex })
      .trim({
        threshold: 18,
        background: { r: 0, g: 0, b: 0, alpha: 1 },
      })
      .png()
      .toBuffer()
  } catch {
    // no trim edge
  }

  const contained = await sharp(input)
    .resize(width, height, {
      fit: 'inside',
      position: 'centre',
      background: fillHex,
    })
    .png()
    .toBuffer()

  return bitmapFromPngBuffer(contained)
}

function isNearBackgroundColor(
  data: Buffer | Uint8Array,
  idx: number,
  bg: { r: number; g: number; b: number },
  tolerance = 14
): boolean {
  const a = data[idx + 3]
  if (a < 20) return true
  return (
    Math.abs(data[idx] - bg.r) <= tolerance &&
    Math.abs(data[idx + 1] - bg.g) <= tolerance &&
    Math.abs(data[idx + 2] - bg.b) <= tolerance
  )
}

/** Desce tinta/gráfico do painel (tipografia IA nas costas) mantendo fundo. */
export function nudgePanelInkDown(
  panel: RgbaBitmap,
  backgroundHex: string,
  shiftRatio: number
): RgbaBitmap {
  const shiftY = Math.max(1, Math.floor(panel.height * shiftRatio))
  if (shiftY <= 0) return panel

  const bg = hexToRgb(backgroundHex)
  const out = createBitmap(panel.width, panel.height, bg)

  for (let y = 0; y < panel.height; y++) {
    for (let x = 0; x < panel.width; x++) {
      const sIdx = (panel.width * y + x) << 2
      if (isNearBackgroundColor(panel.data, sIdx, bg)) continue

      const dy = y + shiftY
      if (dy >= panel.height) continue
      const dIdx = (panel.width * dy + x) << 2
      out.data[dIdx] = panel.data[sIdx]
      out.data[dIdx + 1] = panel.data[sIdx + 1]
      out.data[dIdx + 2] = panel.data[sIdx + 2]
      out.data[dIdx + 3] = panel.data[sIdx + 3]
    }
  }

  return out
}

/**
 * Frente IA/referência: limita arte ao gabarito GAD (margem + tamanho máximo).
 */
export async function fitFrontPanelGadSafeZone(
  panel: RgbaBitmap,
  width: number,
  height: number,
  backgroundHex: string,
  secondaryHex?: string
): Promise<RgbaBitmap> {
  const harmonized = harmonizePanelBackgroundToPrimary(panel, backgroundHex)
  const maxArtW = Math.max(1, Math.floor(width * GAD_FRONT_ART_MAX_COVER_RATIO))
  const maxArtH = Math.max(1, Math.floor(height * GAD_FRONT_ART_MAX_COVER_RATIO))
  const bg = hexToRgb(backgroundHex)
  const fitted = await fitPanelContain(harmonized, maxArtW, maxArtH, backgroundHex)

  const artOnly = bitmapFromPngBuffer(
    transparentizeReferenceArtBackground(
      bitmapToPngBuffer(fitted),
      backgroundHex,
      secondaryHex
    )
  )

  const canvas = createBitmap(width, height, bg)
  const minY = Math.floor(height * GAD_FRONT_ART_INSET_RATIO)
  const maxY = height - minY - artOnly.height
  const centerY = Math.floor(height * GAD_FRONT_REFERENCE_CENTER_Y_RATIO)
  const offsetY = Math.min(maxY, Math.max(minY, centerY - Math.floor(artOnly.height / 2)))
  const offsetX = Math.floor((width - artOnly.width) / 2)

  blitScaledWithAlpha(canvas, artOnly, {
    x: offsetX,
    y: offsetY,
    w: artOnly.width,
    h: artOnly.height,
  })

  harmonizePanelBackgroundToPrimary(canvas, backgroundHex, 34)
  return canvas
}

/**
 * Frente/costas: um único fundo + arte menor centralizada (contain).
 * Frente usa secundária (ex.: branco da referência); costas usa primária.
 */
export async function fitBodyPanelCover(
  panel: RgbaBitmap,
  width: number,
  height: number,
  backgroundHex: string,
  insetRatio = BODY_PANEL_ART_INSET_RATIO
): Promise<RgbaBitmap> {
  const pad = Math.max(6, Math.floor(Math.min(width, height) * insetRatio))
  const innerW = Math.max(1, width - pad * 2)
  const innerH = Math.max(1, height - pad * 2)
  const bg = hexToRgb(backgroundHex)
  const inner = await fitPanelContain(panel, innerW, innerH, backgroundHex)
  const canvas = createBitmap(width, height, bg)
  const offsetX = pad + Math.floor((innerW - inner.width) / 2)
  const offsetY = pad + Math.floor((innerH - inner.height) / 2)
  blitScaledWithAlpha(canvas, inner, {
    x: offsetX,
    y: offsetY,
    w: inner.width,
    h: inner.height,
  })
  return canvas
}

/** Redimensiona para canvas de impressão exato (cover — sem faixas laterais). */
export async function resizePanelToPrintCanvas(
  panel: RgbaBitmap,
  width: number,
  height: number,
  fillHex: string
): Promise<RgbaBitmap> {
  const out = await sharp(bitmapToPngBuffer(panel))
    .resize(width, height, {
      fit: 'cover',
      position: 'centre',
      background: fillHex,
    })
    .png()
    .toBuffer()

  return bitmapFromPngBuffer(out)
}

/** @deprecated AI-only — use resizePanelToPrintCanvas (cover evita bordas do inside). */
export async function resizePanelInside(
  panel: RgbaBitmap,
  width: number,
  height: number,
  fillHex: string
): Promise<RgbaBitmap> {
  const contained = await sharp(bitmapToPngBuffer(panel))
    .flatten({ background: fillHex })
    .resize(width, height, {
      fit: 'inside',
      position: 'centre',
      background: fillHex,
    })
    .png()
    .toBuffer()

  return bitmapFromPngBuffer(contained)
}

export async function fitAllPanelsCover(
  panels: JerseyPanelArt,
  sizes: {
    front: { w: number; h: number }
    back: { w: number; h: number }
    sleeve: { w: number; h: number }
  },
  palette: BrandPalette
): Promise<JerseyPanelArt> {
  const bodyBg = resolveBodyPanelBackground(palette)

  // IA-only: só remove gutter preto do recorte — sem cover, harmonize ou repintura.
  if (isAiOnlyJerseyArt()) {
    const trim = (p: RgbaBitmap) => trimSheetGutterRows(p)
    return {
      front: trim(panels.front),
      back: trim(panels.back),
      sleeveL: trim(panels.sleeveL),
      sleeveR: trim(panels.sleeveR),
    }
  }

  const fitPanel = fitPanelCover
  const [front, back, sleeveL, sleeveR] = await Promise.all([
    fitBodyPanelCover(panels.front, sizes.front.w, sizes.front.h, bodyBg),
    fitBodyPanelCover(panels.back, sizes.back.w, sizes.back.h, bodyBg),
    fitPanel(panels.sleeveL, sizes.sleeve.w, sizes.sleeve.h, bodyBg),
    fitPanel(panels.sleeveR, sizes.sleeve.w, sizes.sleeve.h, bodyBg),
  ])

  return { front, back, sleeveL, sleeveR }
}
