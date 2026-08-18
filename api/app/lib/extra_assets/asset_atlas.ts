import sharp from 'sharp'
import ExtraAssetStorageService from '#services/extra_asset_storage_service'
import type { ExtraAssetsDocumentV1 } from '#lib/extra_assets/types'

const CELL = 512
const PAD = 24

export async function renderAssetAtlasPng(document: ExtraAssetsDocumentV1): Promise<Buffer> {
  const sorted = [...document.assets].sort((a, b) => a.zIndex - b.zIndex)
  const cols = Math.min(4, Math.max(1, sorted.length))
  const rows = Math.max(1, Math.ceil(sorted.length / cols))
  const width = cols * CELL
  const height = rows * CELL

  const composites: Array<{ input: Buffer; left: number; top: number }> = []

  for (let i = 0; i < sorted.length; i++) {
    const asset = sorted[i]
    const col = i % cols
    const row = Math.floor(i / cols)
    const png = await ExtraAssetStorageService.readNormalizedPng(asset)
    if (!png) continue

    const inner = CELL - PAD * 2
    const resized = await sharp(png)
      .resize({ width: inner, height: inner, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer()
    const resizedMeta = await sharp(resized).metadata()
    const rw = resizedMeta.width ?? inner
    const rh = resizedMeta.height ?? inner
    const left = col * CELL + Math.round((CELL - rw) / 2)
    const top = row * CELL + Math.round((CELL - rh) / 2) + 12

    const label = Buffer.from(
      `<svg width="${CELL}" height="36" xmlns="http://www.w3.org/2000/svg">
        <rect width="${CELL}" height="36" fill="#111111"/>
        <text x="12" y="24" fill="#FFFFFF" font-size="20" font-family="Arial">A${i + 1} ${asset.kind}</text>
      </svg>`
    )

    composites.push({ input: resized, left, top })
    composites.push({ input: label, left: col * CELL, top: row * CELL })
  }

  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 240, g: 240, b: 240, alpha: 1 },
    },
  })
    .composite(composites)
    .png()
    .toBuffer()
}
