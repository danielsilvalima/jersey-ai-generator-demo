import sharp from 'sharp'
import ExtraAssetStorageService from '#services/extra_asset_storage_service'
import { knockOutEdgeConnectedBackground } from '#lib/reference_background_normalize'
import { assetBoxOnMockup } from '#lib/extra_assets/placement_guide'
import {
  detectGenerated3dFaceRegions,
  type FaceRegionMap,
} from '#lib/extra_assets/detect_generated_3d_face_regions'
import type { ExtraAssetsDocumentV1 } from '#lib/extra_assets/types'

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`
}

function luma(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b
}

/** Sample corner canvas (JPEG sponsors arrive as opaque white or black squares). */
async function detectCanvasHex(png: Buffer): Promise<string | null> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const width = info.width ?? 0
  const height = info.height ?? 0
  if (width < 8 || height < 8) return null
  const px = (x: number, y: number) => {
    const i = (y * width + x) * 4
    return [data[i], data[i + 1], data[i + 2], data[i + 3]] as const
  }
  const corners = [
    px(1, 1),
    px(width - 2, 1),
    px(1, height - 2),
    px(width - 2, height - 2),
  ]
  const opaque = corners.filter((c) => c[3] > 200)
  if (opaque.length < 3) return null
  const r = Math.round(opaque.reduce((s, c) => s + c[0], 0) / opaque.length)
  const g = Math.round(opaque.reduce((s, c) => s + c[1], 0) / opaque.length)
  const b = Math.round(opaque.reduce((s, c) => s + c[2], 0) / opaque.length)
  const y = luma(r, g, b)
  if (y > 40 && y < 210) return null
  return rgbToHex(r, g, b)
}

async function trimTransparent(png: Buffer): Promise<Buffer> {
  try {
    return await sharp(png).trim({ threshold: 8 }).png().toBuffer()
  } catch {
    return png
  }
}

/**
 * Remove só o quadrado de fundo (JPEG preto/branco). Mantém o campo interno do logo.
 */
export async function prepareSponsorStamp(png: Buffer): Promise<Buffer> {
  const canvasHex = await detectCanvasHex(png)
  if (!canvasHex) return trimTransparent(png)
  return trimTransparent(knockOutEdgeConnectedBackground(png, canvasHex, 42))
}

function paddedBox(
  box: { x: number; y: number; w: number; h: number },
  scale: number
): { x: number; y: number; w: number; h: number } {
  const w = Math.max(8, Math.round(box.w * scale))
  const h = Math.max(8, Math.round(box.h * scale))
  return {
    x: box.x + Math.round((box.w - w) / 2),
    y: box.y + Math.round((box.h - h) / 2),
    w,
    h,
  }
}

type RawRgba = { data: Buffer; width: number; height: number }

/**
 * Multiplies stamp RGB by local 3D-mockup luminance so the mark follows sleeve lighting.
 */
async function matchStampToFabricLighting(
  stampPng: Buffer,
  dest: RawRgba,
  left: number,
  top: number
): Promise<Buffer> {
  const { data, info } = await sharp(stampPng).ensureAlpha().raw().toBuffer({
    resolveWithObject: true,
  })
  const sw = info.width ?? 1
  const sh = info.height ?? 1
  const out = Buffer.from(data)
  for (let y = 0; y < sh; y += 1) {
    for (let x = 0; x < sw; x += 1) {
      const si = (y * sw + x) * 4
      const a = out[si + 3]
      if (a < 12) continue
      const dx = left + x
      const dy = top + y
      if (dx < 0 || dy < 0 || dx >= dest.width || dy >= dest.height) continue
      const di = (dy * dest.width + dx) * 4
      const L = luma(dest.data[di], dest.data[di + 1], dest.data[di + 2]) / 255
      const gain = Math.min(1.22, Math.max(0.64, L / 0.5))
      out[si] = Math.min(255, Math.round(out[si] * gain))
      out[si + 1] = Math.min(255, Math.round(out[si + 1] * gain))
      out[si + 2] = Math.min(255, Math.round(out[si + 2] * gain))
      out[si + 3] = Math.round(a * 0.94)
    }
  }
  return sharp(out, { raw: { width: sw, height: sh, channels: 4 } }).png().toBuffer()
}

function sleeveTiltDeg(face: string, userRotation: number): number {
  if (userRotation) return userRotation
  if (face === 'sleeve_l') return -10
  if (face === 'sleeve_r') return 10
  return 0
}

/**
 * Aplica os PNGs originais no mockup 3D (posição do editor),
 * sem o quadrado do JPEG e com a luz do tecido.
 */
export async function applyLocalAssetFallback(
  mockup3dPng: Buffer,
  document: ExtraAssetsDocumentV1,
  regions?: FaceRegionMap
): Promise<Buffer> {
  const meta = await sharp(mockup3dPng).metadata()
  const width = meta.width ?? 1024
  const height = meta.height ?? 1024
  const faceRegions = regions ?? (await detectGenerated3dFaceRegions(mockup3dPng))
  const destRaw = await sharp(mockup3dPng).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const dest: RawRgba = {
    data: destRaw.data,
    width: destRaw.info.width ?? width,
    height: destRaw.info.height ?? height,
  }
  const sorted = [...document.assets].sort((a, b) => a.zIndex - b.zIndex)
  const overlays: Array<{ input: Buffer; left: number; top: number; blend: 'over' }> = []

  for (const asset of sorted) {
    const png = await ExtraAssetStorageService.readNormalizedPng(asset)
    if (!png) continue
    const isSleeve = asset.placement.face === 'sleeve_l' || asset.placement.face === 'sleeve_r'
    const cleaned = await prepareSponsorStamp(png)
    const box = paddedBox(
      assetBoxOnMockup(asset, width, height, faceRegions),
      isSleeve ? 0.72 : 0.92
    )
    const rotation = sleeveTiltDeg(asset.placement.face, asset.placement.rotationDeg)
    let prepared = sharp(cleaned).resize({
      width: box.w,
      height: box.h,
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    if (rotation) {
      prepared = prepared.rotate(rotation, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
    }
    const sized = await prepared.png().toBuffer()
    const sizedMeta = await sharp(sized).metadata()
    const rw = sizedMeta.width ?? box.w
    const rh = sizedMeta.height ?? box.h
    const left = Math.max(0, Math.min(width - rw, box.x + Math.round((box.w - rw) / 2)))
    const top = Math.max(0, Math.min(height - rh, box.y + Math.round((box.h - rh) / 2)))
    const lit = await matchStampToFabricLighting(sized, dest, left, top)
    overlays.push({ input: lit, left, top, blend: 'over' })
  }

  if (!overlays.length) return mockup3dPng
  return sharp(mockup3dPng).composite(overlays).png().toBuffer()
}

/** true só se MOCKUP_ASSET_PIN_ORIGINALS=1|true|on — padrão é a IA no tecido. */
export function shouldPinOriginalAssets(): boolean {
  const raw = process.env.MOCKUP_ASSET_PIN_ORIGINALS
  if (raw === undefined || raw.trim() === '') return false
  const n = raw.trim().toLowerCase()
  return n === '1' || n === 'true' || n === 'on'
}
