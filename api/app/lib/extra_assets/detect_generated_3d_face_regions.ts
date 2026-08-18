import sharp from 'sharp'
import type { MockupAssetFace } from '#lib/extra_assets/types'
import { MOCKUP3D_FACE_REGIONS } from '#lib/extra_assets/face_regions'

export type FaceRegion = { x: number; y: number; w: number; h: number }
export type FaceRegionMap = Record<MockupAssetFace, FaceRegion>

type Run = { x0: number; x1: number }

function colorDist(a: [number, number, number], b: [number, number, number]): number {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n))
}

function region(x: number, y: number, w: number, h: number): FaceRegion {
  const cx = clamp01(x)
  const cy = clamp01(y)
  return {
    x: cx,
    y: cy,
    w: Math.max(0.04, Math.min(1 - cx, w)),
    h: Math.max(0.04, Math.min(1 - cy, h)),
  }
}

/** Blue/skin garment vs grey studio. White sleeve fabric ≈ background — do not use this to find sleeves. */
function isGarmentPixel(c: [number, number, number]): boolean {
  const maxc = Math.max(c[0], c[1], c[2])
  const minc = Math.min(c[0], c[1], c[2])
  const chroma = maxc - minc
  const avg = (c[0] + c[1] + c[2]) / 3
  return chroma > 28 || avg < 170
}

/**
 * Generated catalog 3D crop is two full-body athletes on a studio plate
 * (side text, banner, torn edges). White short-sleeve graphics blend into
 * the grey backdrop, so sleeve boxes are placed on the outer edges of the
 * detected blue torso at cuff height — not at the head, and not on the chest.
 */
export async function detectGenerated3dFaceRegions(mockup3dPng: Buffer): Promise<FaceRegionMap> {
  const { data, info } = await sharp(mockup3dPng).ensureAlpha().raw().toBuffer({
    resolveWithObject: true,
  })
  const width = info.width ?? 0
  const height = info.height ?? 0
  if (width < 32 || height < 32) return { ...MOCKUP3D_FACE_REGIONS }

  const px = (x: number, y: number): [number, number, number] => {
    const i = (y * width + x) * 4
    return [data[i], data[i + 1], data[i + 2]]
  }

  const gapSamples: Array<[number, number, number]> = []
  const yGap0 = Math.floor(height * 0.35)
  const yGap1 = Math.floor(height * 0.7)
  for (let y = yGap0; y < yGap1; y += 8) {
    gapSamples.push(px(Math.floor(width * 0.49), y))
  }
  const bg: [number, number, number] = [
    Math.round(gapSamples.reduce((s, c) => s + c[0], 0) / gapSamples.length),
    Math.round(gapSamples.reduce((s, c) => s + c[1], 0) / gapSamples.length),
    Math.round(gapSamples.reduce((s, c) => s + c[2], 0) / gapSamples.length),
  ]

  const y0 = Math.floor(height * 0.22)
  const y1 = Math.floor(height * 0.55)
  const cols = new Array<number>(width).fill(0)
  for (let y = y0; y < y1; y += 2) {
    for (let x = 0; x < width; x += 1) {
      if (colorDist(px(x, y), bg) > 90) cols[x] += 1
    }
  }
  const peak = Math.max(...cols, 1)
  const colThresh = peak * 0.18
  const runs: Run[] = []
  let start: number | null = null
  for (let x = 0; x < width; x += 1) {
    if (cols[x] >= colThresh) {
      if (start === null) start = x
    } else if (start !== null) {
      runs.push({ x0: start, x1: x - 1 })
      start = null
    }
  }
  if (start !== null) runs.push({ x0: start, x1: width - 1 })

  const bodies = runs
    .map((run) => ({ ...run, nw: (run.x1 - run.x0) / width }))
    .filter((run) => run.nw >= 0.12)
    .sort((a, b) => a.x0 - b.x0)

  if (bodies.length < 1) return { ...MOCKUP3D_FACE_REGIONS }

  const front = bodies[0]
  const back = bodies.length >= 2 ? bodies[bodies.length - 1] : null

  const yFront = verticalBounds(px, height, bg, front.x0, front.x1)
  const frontBox = {
    x: front.x0 / width,
    y: yFront.y0 / height,
    w: (front.x1 - front.x0) / width,
    h: (yFront.y1 - yFront.y0) / height,
  }

  let backBox = {
    x: 0.52,
    y: frontBox.y,
    w: 0.36,
    h: frontBox.h,
  }
  if (back) {
    const yBack = verticalBounds(px, height, bg, back.x0, back.x1)
    backBox = {
      x: back.x0 / width,
      y: yBack.y0 / height,
      w: (back.x1 - back.x0) / width,
      h: (yBack.y1 - yBack.y0) / height,
    }
  }

  const sleeves = detectFrontSleeves(px, width, height, frontBox, backBox.x)

  return {
    front: region(frontBox.x, frontBox.y, frontBox.w, frontBox.h),
    back: region(backBox.x, backBox.y, backBox.w, backBox.h),
    sleeve_l: sleeves.sleeve_l,
    sleeve_r: sleeves.sleeve_r,
  }
}

/**
 * Short-sleeve cuff sits below the head/shoulder and above the elbow.
 * White flame/cuff ≈ studio grey, so we span the blue torso at that band
 * and hang the boxes on the outer edges (Manga E = viewer left).
 */
function detectFrontSleeves(
  px: (x: number, y: number) => [number, number, number],
  width: number,
  height: number,
  frontBox: FaceRegion,
  backX: number
): { sleeve_l: FaceRegion; sleeve_r: FaceRegion } {
  const sleeveY = frontBox.y + frontBox.h * 0.325
  const sleeveH = frontBox.h * 0.09
  const armW = Math.max(0.05, Math.min(0.085, frontBox.w * 0.2))
  const fallback = {
    sleeve_l: region(frontBox.x - frontBox.w * 0.02, sleeveY, armW, sleeveH),
    sleeve_r: region(frontBox.x + frontBox.w * 0.82, sleeveY, armW, sleeveH),
  }

  const xMin = Math.max(Math.floor(width * 0.08), Math.floor((frontBox.x - 0.06) * width))
  const xMax = Math.min(
    Math.floor(width * Math.max(0.12, backX - 0.04)),
    Math.floor((frontBox.x + frontBox.w + 0.08) * width)
  )
  const yScan0 = Math.max(0, Math.floor(height * sleeveY))
  const yScan1 = Math.min(height, Math.floor(height * (sleeveY + sleeveH)))
  if (xMax <= xMin || yScan1 <= yScan0) return fallback

  const span = garmentSpan(px, xMin, xMax, yScan0, yScan1, width)
  if (span.x1 - span.x0 < 0.12) return fallback

  const leftX = Math.max(0.04, span.x0 - armW * 0.08)
  const rightX = Math.min(backX - armW - 0.02, span.x1 - armW * 0.9)
  return {
    sleeve_l: region(leftX, sleeveY, armW, sleeveH),
    sleeve_r: region(Math.max(span.x0 + 0.04, rightX), sleeveY, armW, sleeveH),
  }
}

function garmentSpan(
  px: (x: number, y: number) => [number, number, number],
  xMin: number,
  xMax: number,
  y0: number,
  y1: number,
  width: number
): { x0: number; x1: number } {
  let left = xMax
  let right = xMin
  for (let y = y0; y < y1; y += 2) {
    for (let x = xMin; x <= xMax; x += 2) {
      if (isGarmentPixel(px(x, y))) {
        if (x < left) left = x
        if (x > right) right = x
      }
    }
  }
  if (right <= left) {
    return { x0: xMin / width, x1: xMax / width }
  }
  return { x0: left / width, x1: right / width }
}

function verticalBounds(
  px: (x: number, y: number) => [number, number, number],
  height: number,
  bg: [number, number, number],
  x0: number,
  x1: number
): { y0: number; y1: number } {
  const yScan0 = Math.floor(height * 0.12)
  const yScan1 = Math.floor(height * 0.96)
  let y0 = height
  let y1 = 0
  for (let y = yScan0; y < yScan1; y += 3) {
    let hit = false
    for (let x = x0; x <= x1; x += 3) {
      if (colorDist(px(x, y), bg) > 90) {
        hit = true
        break
      }
    }
    if (hit) {
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (y1 <= y0) {
    return { y0: Math.floor(height * 0.18), y1: Math.floor(height * 0.92) }
  }
  return { y0, y1 }
}
