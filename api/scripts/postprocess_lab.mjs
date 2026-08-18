/**
 * Post-process lab — catalog_composite_v2
 *
 * Corta a imagem bruta do motor em 5 arquivos:
 *   mockup3d.png | frente.png | costas.png | manga_direita.png | manga_esquerda.png
 *
 * Frente/costas → canvas 60×80 (mais largo que o retângulo estreito da IA).
 * Mangas → canvas 25×55 vertical.
 *
 * Usage:
 *   node scripts/postprocess_lab.mjs [versionLabel] [generationId]
 *   LAB_GEN=139 node scripts/postprocess_lab.mjs v139-split 139
 *
 * Writes to: storage/postprocess-lab/<version>/
 */
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const GEN_ID = String(process.env.LAB_GEN || process.argv[3] || '139')
const GEN = path.join(ROOT, `storage/uploads/generations/${GEN_ID}`)
const OUT_ROOT = path.join(ROOT, 'storage/postprocess-lab')
const VERSION = process.argv[2] || `v2-split-gen${GEN_ID}`

/** Preview / print scale (px/cm). */
const PX_PER_CM = Number(process.env.LAB_PX_PER_CM || 20)

/** Physical panel sizes from catalog_composite_v2 spec. */
const BODY_W = Math.round(60 * PX_PER_CM)
const BODY_H = Math.round(80 * PX_PER_CM)
const SLEEVE_W = Math.round(25 * PX_PER_CM)
const SLEEVE_H = Math.round(55 * PX_PER_CM)

const CFG = {
  whiteLuma: 248,
  /** Column is a gutter if mostly white. */
  gutterWhiteRatio: 0.88,
  /** Row is full-bleed panel art (excludes labels). */
  denseInkRatio: 0.55,
  /** Horizontal white gap between stacked sleeves. */
  sleeveGapWhiteRatio: 0.92,
  sleeveGapMinRows: 4,
  minColumnWidth: 40,
  minPanelHeight: 80,
}

function luma(r, g, b) {
  return 0.299 * r + 0.587 * g + 0.114 * b
}

function isInk(data, W, x, y, whiteLuma = CFG.whiteLuma) {
  const i = (W * y + x) << 2
  if (data[i + 3] < 20) return false
  return luma(data[i], data[i + 1], data[i + 2]) < whiteLuma
}

/**
 * Vertical split: longest near-white column band in the middle → left=3D, right=2D.
 */
function findMockupSplit(data, W, H) {
  const whiteRatio = new Float64Array(W)
  for (let x = 0; x < W; x++) {
    let white = 0
    for (let y = 0; y < H; y++) {
      const i = (W * y + x) << 2
      if (luma(data[i], data[i + 1], data[i + 2]) >= CFG.whiteLuma) white++
    }
    whiteRatio[x] = white / H
  }

  const x0 = Math.floor(W * 0.35)
  const x1 = Math.floor(W * 0.7)
  let best = null
  let runStart = null
  for (let x = x0; x <= x1; x++) {
    const gutter = whiteRatio[x] >= CFG.gutterWhiteRatio
    if (gutter && runStart == null) runStart = x
    if ((!gutter || x === x1) && runStart != null) {
      const end = gutter && x === x1 ? x : x - 1
      const w = end - runStart + 1
      if (!best || w > best.w) best = { x0: runStart, x1: end, w }
      runStart = null
    }
  }
  if (!best) {
    // fallback: whitest column near mid
    let bx = Math.floor(W * 0.5)
    let bs = -1
    for (let x = x0; x < x1; x++) {
      if (whiteRatio[x] > bs) {
        bs = whiteRatio[x]
        bx = x
      }
    }
    return bx
  }
  return best.x0
}

/**
 * Column ink profile → contiguous panel columns (front | back | sleeves).
 */
function findPanelColumns(data, W, H, rightStart) {
  const profile = []
  for (let x = rightStart; x < W; x++) {
    let ink = 0
    for (let y = 0; y < H; y++) {
      if (isInk(data, W, x, y)) ink++
    }
    profile.push({ x, ratio: ink / H })
  }

  const thr = 0.06
  const cols = []
  let on = false
  let s = 0
  for (const { x, ratio } of profile) {
    const hit = ratio > thr
    if (hit && !on) {
      on = true
      s = x
    } else if (!hit && on) {
      on = false
      cols.push({ x0: s, x1: x - 1, w: x - s })
    }
  }
  if (on) cols.push({ x0: s, x1: W - 1, w: W - s })

  return cols.filter((c) => c.w >= CFG.minColumnWidth).sort((a, b) => a.x0 - b.x0)
}

/** Tight Y span of full-bleed art (skips label rows above panels). */
function denseYSpan(data, W, H, x0, x1) {
  const width = x1 - x0 + 1
  const dense = []
  for (let y = 0; y < H; y++) {
    let ink = 0
    for (let x = x0; x <= x1; x++) {
      if (isInk(data, W, x, y)) ink++
    }
    if (ink / width >= CFG.denseInkRatio) dense.push(y)
  }
  if (!dense.length) {
    // fallback: any ink
    let minY = H
    let maxY = 0
    for (let y = 0; y < H; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!isInk(data, W, x, y)) continue
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
    if (maxY < minY) throw new Error(`No ink in column ${x0}-${x1}`)
    return { y0: minY, y1: maxY }
  }
  return { y0: dense[0], y1: dense[dense.length - 1] }
}

/** Trim near-white columns on left/right of a panel crop. */
function trimVerticalWhite(data, W, H, box) {
  let { x0, x1, y0, y1 } = box
  const h = y1 - y0 + 1
  while (x0 < x1) {
    let ink = 0
    for (let y = y0; y <= y1; y++) if (isInk(data, W, x0, y)) ink++
    if (ink / h > 0.08) break
    x0++
  }
  while (x1 > x0) {
    let ink = 0
    for (let y = y0; y <= y1; y++) if (isInk(data, W, x1, y)) ink++
    if (ink / h > 0.08) break
    x1--
  }
  return { x0, x1, y0, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

/**
 * Split sleeve column into top (direita/A) and bottom (esquerda/B)
 * using a near-full-white horizontal gap between two tall art blocks.
 */
function splitSleeveColumn(data, W, H, x0, x1) {
  const width = x1 - x0 + 1
  const whiteRatio = new Float64Array(H)
  const dense = new Uint8Array(H)
  for (let y = 0; y < H; y++) {
    let white = 0
    let ink = 0
    for (let x = x0; x <= x1; x++) {
      const i = (W * y + x) << 2
      const L = luma(data[i], data[i + 1], data[i + 2])
      if (L >= CFG.whiteLuma) white++
      else ink++
    }
    whiteRatio[y] = white / width
    dense[y] = ink / width >= CFG.denseInkRatio ? 1 : 0
  }

  // Candidate gaps: white runs with enough dense panel above AND below
  const candidates = []
  let runStart = null
  for (let y = 0; y < H; y++) {
    const isWhite = whiteRatio[y] >= CFG.sleeveGapWhiteRatio
    if (isWhite && runStart == null) runStart = y
    if ((!isWhite || y === H - 1) && runStart != null) {
      const end = isWhite && y === H - 1 ? y : y - 1
      const h = end - runStart + 1
      if (h >= CFG.sleeveGapMinRows) {
        let above = 0
        let below = 0
        for (let yy = 0; yy < runStart; yy++) if (dense[yy]) above++
        for (let yy = end + 1; yy < H; yy++) if (dense[yy]) below++
        if (above >= CFG.minPanelHeight * 0.5 && below >= CFG.minPanelHeight * 0.5) {
          const midDist = Math.abs((runStart + end) / 2 - H / 2)
          candidates.push({ y0: runStart, y1: end, h, above, below, midDist })
        }
      }
      runStart = null
    }
  }
  if (!candidates.length) throw new Error('Sleeve column: white gap between stacked sleeves not found')

  // Prefer balanced panels near vertical center (not thin pattern stripes)
  candidates.sort((a, b) => {
    const balA = Math.abs(a.above - a.below) + a.midDist * 0.25
    const balB = Math.abs(b.above - b.below) + b.midDist * 0.25
    return balA - balB
  })
  const best = candidates[0]

  const topSpan = denseYSpanInRange(data, W, x0, x1, 0, best.y0 - 1)
  const bottomSpan = denseYSpanInRange(data, W, x0, x1, best.y1 + 1, H - 1)
  const top = trimVerticalWhite(data, W, H, {
    x0,
    x1,
    y0: topSpan.y0,
    y1: topSpan.y1,
  })
  const bottom = trimVerticalWhite(data, W, H, {
    x0,
    x1,
    y0: bottomSpan.y0,
    y1: bottomSpan.y1,
  })

  if (top.h < CFG.minPanelHeight || bottom.h < CFG.minPanelHeight) {
    throw new Error(`Sleeve split too small: top.h=${top.h} bottom.h=${bottom.h}`)
  }
  return { top, bottom, gap: best }
}

function denseYSpanInRange(data, W, x0, x1, yStart, yEnd) {
  const width = x1 - x0 + 1
  const dense = []
  for (let y = yStart; y <= yEnd; y++) {
    let ink = 0
    for (let x = x0; x <= x1; x++) {
      if (isInk(data, W, x, y)) ink++
    }
    if (ink / width >= CFG.denseInkRatio) dense.push(y)
  }
  if (dense.length) return { y0: dense[0], y1: dense[dense.length - 1] }

  let minY = yEnd
  let maxY = yStart
  for (let y = yStart; y <= yEnd; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!isInk(data, W, x, y)) continue
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  if (maxY < minY) throw new Error(`No ink in sleeve range y=${yStart}-${yEnd}`)
  return { y0: minY, y1: maxY }
}

async function extractRect(rawPng, box) {
  const left = Math.max(0, box.x0)
  const top = Math.max(0, box.y0)
  const width = Math.max(1, box.w ?? box.x1 - box.x0 + 1)
  const height = Math.max(1, box.h ?? box.y1 - box.y0 + 1)
  return sharp(rawPng)
    .extract({ left, top, width, height })
    .png()
    .toBuffer()
}

/**
 * Fit crop onto exact panel canvas (60×80 / 25×55).
 * fill = stretch to true physical ratio — AI panels are skinnier than 60×80;
 * stretching width is intentional so outputs match the mold and keep full art.
 */
async function fitToCanvas(cropPng, canvasW, canvasH) {
  return sharp(cropPng)
    .resize(canvasW, canvasH, {
      fit: 'fill',
      kernel: 'lanczos3',
    })
    .png()
    .toBuffer()
}

async function detectCatalogV2Layout(rawPng) {
  const { data, info } = await sharp(rawPng).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width: W, height: H } = info

  const splitX = findMockupSplit(data, W, H)
  const mockup = { x0: 0, x1: Math.max(0, splitX - 1), y0: 0, y1: H - 1 }
  mockup.w = mockup.x1 - mockup.x0 + 1
  mockup.h = mockup.y1 - mockup.y0 + 1

  const cols = findPanelColumns(data, W, H, splitX)
  if (cols.length < 3) {
    throw new Error(`Expected ≥3 panel columns on right (front/back/sleeves), found ${cols.length}`)
  }

  // Three main columns: front, back (wider), sleeves (narrowest / rightmost)
  const sortedByX = [...cols].sort((a, b) => a.x0 - b.x0)
  const sleeveCol = sortedByX[sortedByX.length - 1]
  const bodyCols = sortedByX.slice(0, -1).sort((a, b) => b.w - a.w).slice(0, 2).sort((a, b) => a.x0 - b.x0)
  if (bodyCols.length < 2) throw new Error(`Expected 2 body columns, found ${bodyCols.length}`)
  if (!sleeveCol) throw new Error('Sleeve column not found')

  const frontSpan = denseYSpan(data, W, H, bodyCols[0].x0, bodyCols[0].x1)
  const backSpan = denseYSpan(data, W, H, bodyCols[1].x0, bodyCols[1].x1)
  const front = trimVerticalWhite(data, W, H, {
    x0: bodyCols[0].x0,
    x1: bodyCols[0].x1,
    y0: frontSpan.y0,
    y1: frontSpan.y1,
  })
  const back = trimVerticalWhite(data, W, H, {
    x0: bodyCols[1].x0,
    x1: bodyCols[1].x1,
    y0: backSpan.y0,
    y1: backSpan.y1,
  })

  const sleeves = splitSleeveColumn(data, W, H, sleeveCol.x0, sleeveCol.x1)

  return {
    image: { width: W, height: H },
    splitX,
    mockup,
    front,
    back,
    mangaDireita: sleeves.top,
    mangaEsquerda: sleeves.bottom,
    sleeveGap: sleeves.gap,
    columns: cols,
  }
}

async function makePreview(parts) {
  const gap = 20
  const mockupH = BODY_H
  const mockupMeta = await sharp(parts.mockup3d).metadata()
  const mockupW = Math.round(mockupH * ((mockupMeta.width || 1) / (mockupMeta.height || 1)))
  const mockup = await sharp(parts.mockup3d)
    .resize(mockupW, mockupH, { fit: 'inside' })
    .png()
    .toBuffer()

  const sheetW = mockupW + BODY_W * 2 + SLEEVE_W + gap * 5
  const sheetH = Math.max(BODY_H, SLEEVE_H * 2 + gap) + gap * 2

  return sharp({
    create: { width: sheetW, height: sheetH, channels: 4, background: '#1a1a1a' },
  })
    .composite([
      { input: mockup, left: gap, top: gap },
      { input: parts.frente, left: mockupW + gap * 2, top: gap },
      { input: parts.costas, left: mockupW + BODY_W + gap * 3, top: gap },
      { input: parts.manga_direita, left: mockupW + BODY_W * 2 + gap * 4, top: gap },
      {
        input: parts.manga_esquerda,
        left: mockupW + BODY_W * 2 + gap * 4,
        top: gap * 2 + SLEEVE_H,
      },
    ])
    .jpeg({ quality: 92 })
    .toBuffer()
}

async function resolveSourcePng() {
  const candidates = [
    'ia-resposta-bruta.png',
    'motor-raw-composito.png',
    'catalogo-composito.png',
    'arte.png',
  ]
  for (const name of candidates) {
    const p = path.join(GEN, name)
    try {
      await readFile(p)
      return p
    } catch {
      // next
    }
  }
  throw new Error(`No composite PNG found in ${GEN}`)
}

async function main() {
  const outDir = path.join(OUT_ROOT, VERSION)
  await mkdir(outDir, { recursive: true })

  const rawPath = await resolveSourcePng()
  const raw = await readFile(rawPath)
  const detected = await detectCatalogV2Layout(raw)

  await writeFile(path.join(outDir, 'detected-boxes.json'), JSON.stringify(detected, null, 2))

  const cropMockup = await extractRect(raw, detected.mockup)
  const cropFront = await extractRect(raw, detected.front)
  const cropBack = await extractRect(raw, detected.back)
  const cropSleeveR = await extractRect(raw, detected.mangaDireita)
  const cropSleeveL = await extractRect(raw, detected.mangaEsquerda)

  await writeFile(path.join(outDir, '00-crop-mockup3d.png'), cropMockup)
  await writeFile(path.join(outDir, '00-crop-frente.png'), cropFront)
  await writeFile(path.join(outDir, '00-crop-costas.png'), cropBack)
  await writeFile(path.join(outDir, '00-crop-manga_direita.png'), cropSleeveR)
  await writeFile(path.join(outDir, '00-crop-manga_esquerda.png'), cropSleeveL)

  const mockup3d = await sharp(cropMockup).png().toBuffer()
  const frente = await fitToCanvas(cropFront, BODY_W, BODY_H)
  const costas = await fitToCanvas(cropBack, BODY_W, BODY_H)
  const manga_direita = await fitToCanvas(cropSleeveR, SLEEVE_W, SLEEVE_H)
  const manga_esquerda = await fitToCanvas(cropSleeveL, SLEEVE_W, SLEEVE_H)

  await writeFile(path.join(outDir, 'mockup3d.png'), mockup3d)
  await writeFile(path.join(outDir, 'frente.png'), frente)
  await writeFile(path.join(outDir, 'costas.png'), costas)
  await writeFile(path.join(outDir, 'manga_direita.png'), manga_direita)
  await writeFile(path.join(outDir, 'manga_esquerda.png'), manga_esquerda)

  const preview = await makePreview({
    mockup3d,
    frente,
    costas,
    manga_direita,
    manga_esquerda,
  })
  await writeFile(path.join(outDir, 'preview-sheet.jpg'), preview)

  const metas = {}
  for (const [name, buf] of Object.entries({
    mockup3d,
    frente,
    costas,
    manga_direita,
    manga_esquerda,
  })) {
    const m = await sharp(buf).metadata()
    metas[name] = {
      width: m.width,
      height: m.height,
      aspect: Number(((m.width || 1) / (m.height || 1)).toFixed(4)),
    }
  }

  await writeFile(
    path.join(outDir, 'config.json'),
    JSON.stringify(
      {
        version: VERSION,
        generationId: GEN_ID,
        mode: 'catalog_composite_v2_split',
        source: rawPath,
        canvas: {
          body: `${BODY_W}x${BODY_H} (60x80 cm @ ${PX_PER_CM}px/cm)`,
          sleeve: `${SLEEVE_W}x${SLEEVE_H} (25x55 cm @ ${PX_PER_CM}px/cm)`,
          bodyTargetAspect: 60 / 80,
          sleeveTargetAspect: 25 / 55,
        },
        outputs: metas,
        detected,
      },
      null,
      2
    )
  )

  console.log(`OK → ${outDir}`)
  console.log('outputs', metas)
  console.log('crops aspect', {
    front: (detected.front.w / detected.front.h).toFixed(3),
    back: (detected.back.w / detected.back.h).toFixed(3),
    targetBody: (60 / 80).toFixed(3),
  })
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
