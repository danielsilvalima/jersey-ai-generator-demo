import { PDFDocument, rgb } from 'pdf-lib'
import sharp from 'sharp'
import { isAiOnlyJerseyArt } from '#lib/jersey_pipeline_mode'
import type { MoldPanelSpec } from '#lib/mold_template'
import { PRINT_DPI } from '#lib/mold_template'
import { cmToPx } from '#lib/rgba_bitmap'

/** Converte PNG de um painel para bytes embeddáveis no PDF. */
export async function panelPngToEmbedBytes(pngBuffer: Buffer): Promise<Uint8Array> {
  return new Uint8Array(pngBuffer)
}

/**
 * PDF de produção: cada painel na posição física correta (cm), fundo escuro, rótulo.
 * Dimensões em pontos PDF (1 pt = 1/72 inch).
 */
export async function buildSublimationMoldPdf(
  panels: { spec: MoldPanelSpec; pngBuffer: Buffer }[]
): Promise<Buffer> {
  if (panels.length === 0) {
    const doc = await PDFDocument.create()
    const page = doc.addPage([595, 842])
    page.drawText('Nenhum painel selecionado.', { x: 50, y: 800, size: 12, color: rgb(1, 1, 1) })
    return Buffer.from(await doc.save())
  }

  const cmToPt = (cm: number) => (cm / 2.54) * 72
  const marginCm = 2
  const gapCm = 1.5

  let cursorX = marginCm
  let cursorY = marginCm
  let rowH = 0
  let pageW = marginCm * 2
  let pageH = marginCm * 2

  for (const { spec } of panels) {
    const w = spec.cmWidth
    const h = spec.cmHeight
    if (cursorX + w > 120 && cursorX > marginCm) {
      cursorX = marginCm
      cursorY += rowH + gapCm
      rowH = 0
    }
    rowH = Math.max(rowH, h)
    cursorX += w + gapCm
    pageW = Math.max(pageW, cursorX + marginCm)
    pageH = Math.max(pageH, cursorY + h + marginCm * 2)
  }

  pageW = Math.min(Math.max(pageW, 40), 200)
  pageH = Math.min(Math.max(pageH, 30), 200)

  const doc = await PDFDocument.create()
  const page = doc.addPage([cmToPt(pageW), cmToPt(pageH)])

  page.drawRectangle({
    x: 0,
    y: 0,
    width: cmToPt(pageW),
    height: cmToPt(pageH),
    color: rgb(0.03, 0.03, 0.04),
  })

  cursorX = marginCm
  cursorY = marginCm
  rowH = 0

  for (const { spec, pngBuffer } of panels) {
    const w = spec.cmWidth
    const h = spec.cmHeight
    if (cursorX + w > pageW - marginCm && cursorX > marginCm) {
      cursorX = marginCm
      cursorY += rowH + gapCm
      rowH = 0
    }

    const xPt = cmToPt(cursorX)
    const yPt = cmToPt(pageH - cursorY - h)

    const png = await doc.embedPng(await panelPngToEmbedBytes(pngBuffer))
    page.drawImage(png, {
      x: xPt,
      y: yPt,
      width: cmToPt(w),
      height: cmToPt(h),
    })

    page.drawText(spec.label, {
      x: xPt,
      y: yPt + cmToPt(h) + 4,
      size: 8,
      color: rgb(0.85, 0.85, 0.85),
    })

    rowH = Math.max(rowH, h)
    cursorX += w + gapCm
  }

  page.drawText(`EstampaFlow · sublimação total · ${PRINT_DPI} DPI por painel`, {
    x: cmToPt(marginCm),
    y: cmToPt(marginCm * 0.6),
    size: 7,
    color: rgb(0.55, 0.55, 0.55),
  })

  return Buffer.from(await doc.save())
}

/** IA-only: painéis já são recortes do motor — nunca redimensionar de novo. */
export async function upscalePanelToPrintDpi(
  pngBuffer: Buffer,
  _spec: MoldPanelSpec,
  _dpi = PRINT_DPI
): Promise<Buffer> {
  if (isAiOnlyJerseyArt()) {
    return pngBuffer
  }

  const spec = _spec
  const dpi = _dpi
  const targetW = cmToPx(spec.cmWidth, dpi)
  const targetH = cmToPx(spec.cmHeight, dpi)
  return sharp(pngBuffer).resize(targetW, targetH, { fit: 'fill' }).png().toBuffer()
}
