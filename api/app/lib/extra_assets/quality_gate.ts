import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import {
  CATALOG_COMPOSITE_SPLIT_FILES,
  type CatalogCompositeSplitMeta,
} from '#lib/catalog_composite_asset_splitter'

export type PanelChecksums = {
  front: string
  back: string
  sleeveLeft: string
  sleeveRight: string
}

function sha256(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex')
}

export async function readPanelChecksums(dir: string): Promise<PanelChecksums> {
  const files = CATALOG_COMPOSITE_SPLIT_FILES
  const [front, back, sleeveLeft, sleeveRight] = await Promise.all([
    readFile(`${dir}/${files.front}`),
    readFile(`${dir}/${files.back}`),
    readFile(`${dir}/${files.sleeveLeft}`),
    readFile(`${dir}/${files.sleeveRight}`),
  ])
  return {
    front: sha256(front),
    back: sha256(back),
    sleeveLeft: sha256(sleeveLeft),
    sleeveRight: sha256(sleeveRight),
  }
}

export function panelChecksumsMatch(before: PanelChecksums, after: PanelChecksums): boolean {
  return (
    before.front === after.front &&
    before.back === after.back &&
    before.sleeveLeft === after.sleeveLeft &&
    before.sleeveRight === after.sleeveRight
  )
}

export function isValidMockupBox(
  meta: CatalogCompositeSplitMeta | null
): meta is CatalogCompositeSplitMeta {
  if (!meta?.boxes?.mockup3d) return false
  const box = meta.boxes.mockup3d
  if (box.w < 32 || box.h < 32) return false
  const ratio = box.w / Math.max(1, meta.sourceWidth)
  return ratio >= 0.18 && ratio <= 0.62
}
