import { mkdir, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import type { MoldPanelKey } from '#lib/mold_template'

const PANEL_THUMB_MAX_EDGE = 720
const SHEET_THUMB_MAX_WIDTH = 960
const JPEG_QUALITY = 72

const PANEL_THUMB_KEYS: MoldPanelKey[] = [
  'painel_frente',
  'painel_costas',
  'manga_e',
  'manga_d',
]

export function previewDirRelative(generationId: number): string {
  return `uploads/generations/${generationId}/preview`
}

export function panelThumbRelative(generationId: number, panelKey: MoldPanelKey): string {
  return `${previewDirRelative(generationId)}/painel-${panelKey}.jpg`
}

export function sheetThumbRelative(generationId: number): string {
  return `${previewDirRelative(generationId)}/folha.jpg`
}

async function toJpegThumb(input: Buffer, maxEdge: number): Promise<Buffer> {
  return sharp(input)
    .rotate()
    .resize({
      width: maxEdge,
      height: maxEdge,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
    .toBuffer()
}

/**
 * Writes lightweight JPEG previews for UI (Geração + Histórico).
 * 300 DPI panels remain untouched for ZIP download.
 */
export async function writeGenerationPreviewThumbs(params: {
  absDir: string
  generationId: number
  panelPrintPngs: { key: MoldPanelKey; buffer: Buffer }[]
  sheetPng?: Buffer | null
}): Promise<void> {
  const previewAbs = `${params.absDir}/preview`
  await mkdir(previewAbs, { recursive: true })

  const wanted = new Set(PANEL_THUMB_KEYS)
  await Promise.all(
    params.panelPrintPngs
      .filter((p) => wanted.has(p.key))
      .map(async (panel) => {
        const thumb = await toJpegThumb(panel.buffer, PANEL_THUMB_MAX_EDGE)
        await writeFile(`${previewAbs}/painel-${panel.key}.jpg`, thumb)
      })
  )

  if (params.sheetPng && params.sheetPng.length > 0) {
    const sheet = await toJpegThumb(params.sheetPng, SHEET_THUMB_MAX_WIDTH)
    await writeFile(`${previewAbs}/folha.jpg`, sheet)
  }
}
