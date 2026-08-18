import sharp from 'sharp'
import type { ExtraAssetsDocumentV1, MockupAssetFace, MockupAssetV1 } from '#lib/extra_assets/types'
import { FACE_REGION_LABELS, MOCKUP3D_FACE_REGIONS } from '#lib/extra_assets/face_regions'
import {
  detectGenerated3dFaceRegions,
  type FaceRegionMap,
} from '#lib/extra_assets/detect_generated_3d_face_regions'

export { MOCKUP3D_FACE_REGIONS, FACE_REGION_LABELS } from '#lib/extra_assets/face_regions'

export function faceBoxPx(
  face: MockupAssetFace,
  width: number,
  height: number,
  regions: FaceRegionMap = MOCKUP3D_FACE_REGIONS
): { x: number; y: number; w: number; h: number } {
  const r = regions[face]
  return {
    x: Math.round(r.x * width),
    y: Math.round(r.y * height),
    w: Math.max(1, Math.round(r.w * width)),
    h: Math.max(1, Math.round(r.h * height)),
  }
}

export function assetBoxOnMockup(
  asset: MockupAssetV1,
  mockupWidth: number,
  mockupHeight: number,
  regions: FaceRegionMap = MOCKUP3D_FACE_REGIONS
): { x: number; y: number; w: number; h: number } {
  const face = faceBoxPx(asset.placement.face, mockupWidth, mockupHeight, regions)
  const w = Math.max(8, Math.min(face.w, Math.round(asset.placement.widthRatio * face.w)))
  const h = Math.max(8, Math.min(face.h, Math.round(asset.placement.heightRatio * face.h)))
  const x = Math.min(face.x + face.w - w, Math.max(face.x, face.x + Math.round(asset.placement.xRatio * face.w)))
  const y = Math.min(face.y + face.h - h, Math.max(face.y, face.y + Math.round(asset.placement.yRatio * face.h)))
  return { x, y, w, h }
}

function svgEscape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export async function renderPlacementGuidePng(
  mockup3dPng: Buffer,
  document: ExtraAssetsDocumentV1,
  regions?: FaceRegionMap
): Promise<Buffer> {
  const meta = await sharp(mockup3dPng).metadata()
  const width = meta.width ?? 1024
  const height = meta.height ?? 1024
  const faceRegions = regions ?? (await detectGenerated3dFaceRegions(mockup3dPng))
  const sorted = [...document.assets].sort((a, b) => a.zIndex - b.zIndex)

  const regionGuides = (['sleeve_l', 'sleeve_r', 'front', 'back'] as MockupAssetFace[])
    .map((face) => {
      const r = faceRegions[face]
      const x = Math.round(r.x * width)
      const y = Math.round(r.y * height)
      const w = Math.round(r.w * width)
      const h = Math.round(r.h * height)
      const isSleeve = face === 'sleeve_l' || face === 'sleeve_r'
      return `<g opacity="${isSleeve ? '0.55' : '0.25'}">
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${isSleeve ? '#22D3EE' : '#94A3B8'}" stroke-width="${isSleeve ? 3 : 2}" stroke-dasharray="${isSleeve ? '0' : '8 6'}"/>
        <text x="${x + 6}" y="${y + 20}" fill="${isSleeve ? '#22D3EE' : '#94A3B8'}" font-size="16" font-family="Arial">${svgEscape(FACE_REGION_LABELS[face])}</text>
      </g>`
    })
    .join('')

  const boxes = sorted
    .map((asset, index) => {
      const box = assetBoxOnMockup(asset, width, height, faceRegions)
      const faceLabel = FACE_REGION_LABELS[asset.placement.face]
      const label = `A${index + 1} ${faceLabel}`
      return `<g>
        <rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="rgba(255,45,45,0.12)" stroke="#FF2D2D" stroke-width="4"/>
        <rect x="${box.x}" y="${Math.max(0, box.y - 28)}" width="${Math.min(Math.max(box.w, 140), 320)}" height="28" fill="#FF2D2D"/>
        <text x="${box.x + 6}" y="${Math.max(18, box.y - 8)}" fill="#FFFFFF" font-size="18" font-family="Arial">${svgEscape(label)}</text>
      </g>`
    })
    .join('')

  const overlay = Buffer.from(
    `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${regionGuides}${boxes}</svg>`
  )

  return sharp(mockup3dPng)
    .composite([{ input: overlay, blend: 'over' }])
    .png()
    .toBuffer()
}
