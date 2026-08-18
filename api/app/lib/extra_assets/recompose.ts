import { readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import {
  CATALOG_COMPOSITE_SPLIT_FILES,
  type CatalogCompositeSplitMeta,
} from '#lib/catalog_composite_asset_splitter'

/**
 * Cola o mockup 3D editado na caixa esquerda da folha, sem tocar nos painéis 2D.
 */
export async function recomposeCatalogSheet(input: {
  dir: string
  sheetPng: Buffer
  editedMockup3dPng: Buffer
  meta: CatalogCompositeSplitMeta
}): Promise<{ sheetPng: Buffer; mockup3dPng: Buffer; mockup3dJpeg: Buffer }> {
  const box = input.meta.boxes.mockup3d
  let edited = input.editedMockup3dPng
  const editedMeta = await sharp(edited).metadata()
  const ew = editedMeta.width ?? 0
  const eh = editedMeta.height ?? 0

  // Se o motor devolveu a folha inteira (paisagem larga), recorta a coluna 3D.
  if (ew > 0 && eh > 0 && ew / eh > 1.35) {
    const cropW = Math.round(ew * (input.meta.mockupWidthRatio || 0.3))
    edited = await sharp(edited).extract({ left: 0, top: 0, width: cropW, height: eh }).png().toBuffer()
  }

  const fitted = await sharp(edited)
    .resize(box.w, box.h, { fit: 'fill' })
    .png()
    .toBuffer()

  const sheetPng = await sharp(input.sheetPng)
    .composite([{ input: fitted, left: box.x, top: box.y }])
    .png()
    .toBuffer()

  const mockup3dPng = fitted
  const mockup3dJpeg = await sharp(fitted).jpeg({ quality: 88 }).toBuffer()

  const files = CATALOG_COMPOSITE_SPLIT_FILES
  await writeFile(`${input.dir}/${files.mockup3d}`, mockup3dPng)
  await writeFile(`${input.dir}/mockup.jpg`, mockup3dJpeg)
  await writeFile(`${input.dir}/arte.png`, sheetPng)

  return { sheetPng, mockup3dPng, mockup3dJpeg }
}

export async function readSplitMeta(dir: string): Promise<CatalogCompositeSplitMeta | null> {
  try {
    const raw = await readFile(`${dir}/${CATALOG_COMPOSITE_SPLIT_FILES.meta}`, 'utf8')
    return JSON.parse(raw) as CatalogCompositeSplitMeta
  } catch {
    return null
  }
}
