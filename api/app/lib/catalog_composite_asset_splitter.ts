import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

/**
 * Split da folha composta da IA em 5 assets reutilizáveis.
 *
 * ============================================================================
 * QUANDO REUTILIZAR ESTE MÓDULO
 * ============================================================================
 * Qualquer fluxo cujo motor devolva UMA folha no contrato:
 *   esquerda = coluna 3D detectada (frente + verso do boneco, UM arquivo)
 *   direita  = matriz 2D com 4 retângulos
 *     TOPO:   frente 60×80 | costas 60×80
 *     BAIXO:  manga esquerda 25×55 | manga direita 25×55 (verticais)
 *
 * Fluxos atuais:
 *   - catalog_composite_v2      (camisa de futebol)
 *   - catalog_composite_tee_v2  (camisa comum)
 *
 * Fluxos futuros (outro tipo de camisa): se o prompt do motor seguir o mesmo
 * layout 3D+4 retângulos, chamar `persistCatalogCompositeSplitAssets` depois
 * de gravar `ia-resposta-bruta.png`. Não duplicar a lógica de recorte.
 *
 * NÃO usar em:
 *   - legado sports / referência / molde GAD (`composeSublimationMold`)
 *   - catalog_composite_v1 (gabarito técnico, não são 4 retângulos limpos)
 *
 * Fonte: PNG lossless da IA (`ia-resposta-bruta.png` / `cycle.rawPng`).
 * Resolução: nativa do recorte — a IA não entrega 300 DPI de produção.
 *
 * Transparência: os 4 painéis 2D saem com fundo transparente (gutter branco
 * nas bordas vira alpha). O mockup 3D permanece opaco (fundo do estúdio) e
 * é SEMPRE o recorte da coluna esquerda até a costura 3D/2D detectada
 * (frente e verso juntos — nunca dois arquivos). O prompt pede 30%, mas a IA
 * desenha a coluna 3D mais larga (~45–55%); a costura é medida na imagem.
 *
 * Doc de produto/ajuste: `docs/SPLIT_FOLHA_COMPOSTA.md` — alterar código e MD juntos.
 *
 * Ajuste fino (thresholds / caixas): alterar SÓ este arquivo. Pipeline e
 * `node ace split:composite-assets` chamam a mesma função.
 */

export const CATALOG_COMPOSITE_SPLIT_FILES = {
  mockup3d: 'mockup-3d.png',
  front: 'matriz-2d-frente.png',
  back: 'matriz-2d-costas.png',
  sleeveLeft: 'matriz-2d-manga-esquerda.png',
  sleeveRight: 'matriz-2d-manga-direita.png',
  meta: 'composite-split-meta.json',
} as const

export const CATALOG_COMPOSITE_SPLIT_SOURCE_CANDIDATES = [
  'ia-resposta-bruta.png',
  'arte.png',
] as const

/** Varredura da costura 3D/2D (topo branco do canvas 2D vs banner azul do estúdio 3D). */
const SEAM_SCAN_START_RATIO = 0.22
const SEAM_SCAN_END_RATIO = 0.62
const SEAM_TOP_BAND_RATIO = 0.12
const SEAM_WHITE_RATIO = 0.62
const SEAM_RUN_PX = 14
const SEAM_FALLBACK_RATIO = 0.48
/** Folga à esquerda da costura para o recorte do mockup não comer o canvas 2D. */
const MOCKUP_SEAM_INSET_PX = 4
/** Painéis 2D têm rótulos; figuras 3D ocupam a altura toda — rejeitar blobs altos demais. */
const MAX_PANEL_HEIGHT_RATIO = 0.78
const MIN_PANEL_AREA_RATIO = 0.008
const MAX_PANEL_AREA_RATIO = 0.28
const WHITE_LUMA = 242
const WHITE_CHROMA = 18
const EXTRACT_INSET_PX = 1

export type SplitBox = {
  x: number
  y: number
  w: number
  h: number
}

export type CatalogCompositeSplitMeta = {
  sourceWidth: number
  sourceHeight: number
  usedFallback: boolean
  panelCountDetected: number
  /** Primeira coluna do canvas 2D (branco no topo). */
  seamX: number
  /** seamX / sourceWidth — típico 0.45–0.55, não o 0.30 do prompt. */
  mockupWidthRatio: number
  boxes: {
    mockup3d: SplitBox
    front: SplitBox
    back: SplitBox
    sleeveLeft: SplitBox
    sleeveRight: SplitBox
  }
}

export type CatalogCompositeSplitAssets = {
  mockup3dPng: Buffer
  frontPng: Buffer
  backPng: Buffer
  sleeveLeftPng: Buffer
  sleeveRightPng: Buffer
  mockup3dJpeg: Buffer
  meta: CatalogCompositeSplitMeta
}

type PanelBox = SplitBox & { area: number }

function luma(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b
}

function isNearWhite(r: number, g: number, b: number, a: number): boolean {
  if (a < 20) return true
  const maxc = Math.max(r, g, b)
  const minc = Math.min(r, g, b)
  return luma(r, g, b) >= WHITE_LUMA && maxc - minc <= WHITE_CHROMA
}

function clampBox(box: SplitBox, width: number, height: number, inset = 0): SplitBox {
  const x = Math.max(0, Math.floor(box.x + inset))
  const y = Math.max(0, Math.floor(box.y + inset))
  const w = Math.max(1, Math.min(width - x, Math.floor(box.w - inset * 2)))
  const h = Math.max(1, Math.min(height - y, Math.floor(box.h - inset * 2)))
  return { x, y, w, h }
}

async function extractBox(
  sourcePng: Buffer,
  box: SplitBox,
  width: number,
  height: number,
  inset = EXTRACT_INSET_PX
): Promise<Buffer> {
  const clipped = clampBox(box, width, height, inset)
  return sharp(sourcePng)
    .extract({ left: clipped.x, top: clipped.y, width: clipped.w, height: clipped.h })
    .png()
    .toBuffer()
}

/** Coluna 3D até a costura: boneco de frente e de verso no mesmo arquivo. */
function mockupColumnBox(width: number, height: number, seamX: number): SplitBox {
  return {
    x: 0,
    y: 0,
    w: Math.max(1, Math.min(width, seamX - MOCKUP_SEAM_INSET_PX)),
    h: height,
  }
}

/**
 * Costura vertical entre o estúdio 3D (banner azul no topo) e o canvas 2D (topo branco).
 * Varre x em [22%, 62%]; a costura é o primeiro x com ~14 px seguidos de topo quase branco.
 */
function detectSeamX(data: Buffer, width: number, height: number): number {
  const scanStart = Math.max(0, Math.floor(width * SEAM_SCAN_START_RATIO))
  const scanEnd = Math.min(width - 1, Math.floor(width * SEAM_SCAN_END_RATIO))
  const topH = Math.max(1, Math.round(height * SEAM_TOP_BAND_RATIO))
  const runNeed = Math.max(1, SEAM_RUN_PX)
  let run = 0

  for (let x = scanStart; x <= scanEnd; x++) {
    let white = 0
    for (let y = 0; y < topH; y++) {
      const i = (width * y + x) << 2
      if (isNearWhite(data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!)) white++
    }
    if (white / topH >= SEAM_WHITE_RATIO) {
      run++
      if (run >= runNeed) return x - runNeed + 1
    } else {
      run = 0
    }
  }

  return Math.max(1, Math.round(width * SEAM_FALLBACK_RATIO))
}

/**
 * Converte o gutter branco das bordas em alpha, sem furar branco interno da arte.
 * Flood-fill a partir das bordas; pixels claros no meio do padrão permanecem.
 */
async function knockoutEdgeWhiteToAlpha(png: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width, height } = info
  const pixels = Buffer.from(data)
  const visited = new Uint8Array(width * height)
  const stack: number[] = []

  const pushIf = (idx: number) => {
    if (idx < 0 || idx >= visited.length || visited[idx]) return
    const i = idx << 2
    if (!isNearWhite(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!, pixels[i + 3]!)) return
    visited[idx] = 1
    stack.push(idx)
  }

  for (let x = 0; x < width; x++) {
    pushIf(x)
    pushIf((height - 1) * width + x)
  }
  for (let y = 0; y < height; y++) {
    pushIf(y * width)
    pushIf(y * width + width - 1)
  }

  while (stack.length) {
    const idx = stack.pop()!
    const i = idx << 2
    pixels[i + 3] = 0
    const x = idx % width
    const y = (idx / width) | 0
    if (x > 0) pushIf(idx - 1)
    if (x < width - 1) pushIf(idx + 1)
    if (y > 0) pushIf(idx - width)
    if (y < height - 1) pushIf(idx + width)
  }

  return sharp(pixels, { raw: { width, height, channels: 4 } }).png().toBuffer()
}

async function trimTransparentEdges(png: Buffer): Promise<Buffer> {
  const before = await sharp(png).metadata()
  const trimmed = await sharp(png)
    .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 })
    .png()
    .toBuffer()
  const after = await sharp(trimmed).metadata()
  if (!before.width || !before.height || !after.width || !after.height) return png
  if (after.width < before.width * 0.4 || after.height < before.height * 0.4) return png
  return trimmed
}

async function panelPngWithTransparency(sourcePng: Buffer, box: SplitBox, width: number, height: number): Promise<Buffer> {
  const cropped = await extractBox(sourcePng, box, width, height)
  const knocked = await knockoutEdgeWhiteToAlpha(cropped)
  try {
    return await trimTransparentEdges(knocked)
  } catch {
    return knocked
  }
}

function geometricBoxes(
  width: number,
  height: number,
  seamX: number
): {
  mockup3d: SplitBox
  front: SplitBox
  back: SplitBox
  sleeveLeft: SplitBox
  sleeveRight: SplitBox
} {
  const splitX = Math.max(1, Math.min(width - 1, seamX))
  const rightW = Math.max(1, width - splitX)
  const pad = Math.max(4, Math.round(Math.min(rightW, height) * 0.03))
  const gutter = Math.max(4, Math.round(Math.min(rightW, height) * 0.02))
  const ix = splitX + pad
  const iy = pad
  const iw = Math.max(2, rightW - pad * 2)
  const ih = Math.max(2, height - pad * 2)
  const cellW = Math.max(1, Math.floor((iw - gutter) / 2))
  const cellH = Math.max(1, Math.floor((ih - gutter) / 2))

  return {
    mockup3d: mockupColumnBox(width, height, seamX),
    front: { x: ix, y: iy, w: cellW, h: cellH },
    back: { x: ix + cellW + gutter, y: iy, w: cellW, h: cellH },
    sleeveLeft: { x: ix, y: iy + cellH + gutter, w: cellW, h: cellH },
    sleeveRight: { x: ix + cellW + gutter, y: iy + cellH + gutter, w: cellW, h: cellH },
  }
}

function classifyFourPanels(
  boxes: PanelBox[]
): { front: PanelBox; back: PanelBox; sleeveLeft: PanelBox; sleeveRight: PanelBox } | null {
  if (boxes.length < 4) return null
  const top4 = [...boxes].sort((a, b) => b.area - a.area).slice(0, 4)
  const cys = top4.map((b) => b.y + b.h / 2).sort((a, b) => a - b)
  const midY = (cys[1]! + cys[2]!) / 2
  const top = top4.filter((b) => b.y + b.h / 2 < midY).sort((a, b) => a.x - b.x)
  const bottom = top4.filter((b) => b.y + b.h / 2 >= midY).sort((a, b) => a.x - b.x)
  if (top.length !== 2 || bottom.length !== 2) return null
  return {
    front: top[0]!,
    back: top[1]!,
    sleeveLeft: bottom[0]!,
    sleeveRight: bottom[1]!,
  }
}

function detectRightPanels(
  data: Buffer,
  width: number,
  height: number,
  seamX: number
): PanelBox[] {
  const step = width > 1000 ? 2 : 1
  const gw = Math.ceil(width / step)
  const gh = Math.ceil(height / step)
  const visited = new Uint8Array(gw * gh)
  const searchMinGx = Math.floor(seamX / step)
  const minArea = width * height * MIN_PANEL_AREA_RATIO
  const maxArea = width * height * MAX_PANEL_AREA_RATIO
  const maxPanelH = height * MAX_PANEL_HEIGHT_RATIO
  const boxes: PanelBox[] = []

  const isContent = (gx: number, gy: number) => {
    const x = Math.min(width - 1, gx * step)
    const y = Math.min(height - 1, gy * step)
    const i = (width * y + x) << 2
    return !isNearWhite(data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!)
  }

  for (let gy = 0; gy < gh; gy++) {
    for (let gx = searchMinGx; gx < gw; gx++) {
      const vi = gy * gw + gx
      if (visited[vi] || !isContent(gx, gy)) continue

      let minX = gx
      let maxX = gx
      let minY = gy
      let maxY = gy
      let count = 0
      const stack = [vi]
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
          if (nx < searchMinGx || ny < 0 || nx >= gw || ny >= gh) continue
          const ni = ny * gw + nx
          if (visited[ni] || !isContent(nx, ny)) continue
          visited[ni] = 1
          stack.push(ni)
        }
      }

      const x = minX * step
      const y = minY * step
      const w = Math.max(1, (maxX - minX + 1) * step)
      const h = Math.max(1, (maxY - minY + 1) * step)
      const area = w * h
      if (area < minArea || area > maxArea || count < 80) continue
      if (h > maxPanelH) continue
      const cx = x + w / 2
      if (cx < seamX) continue
      boxes.push({ x, y, w, h, area })
    }
  }

  return boxes.sort((a, b) => b.area - a.area)
}

/**
 * Recorta a folha composta em mockup 3D + 4 painéis 2D.
 * Mockup 3D: coluna esquerda até a costura 3D/2D detectada (frente+verso, 1 arquivo).
 * Painéis 2D: blobs só à direita da costura; rejeita altura > 78% do canvas; fallback grade 2×2.
 */
export async function splitCatalogCompositeAssets(sourcePng: Buffer): Promise<CatalogCompositeSplitAssets> {
  const normalized = await sharp(sourcePng).rotate().png().toBuffer()
  const { data, info } = await sharp(normalized).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const width = info.width
  const height = info.height
  if (width < 32 || height < 32) {
    throw new Error('Folha composta inválida para recorte (dimensões insuficientes).')
  }

  const seamX = detectSeamX(data, width, height)
  const detected = detectRightPanels(data, width, height, seamX)
  const classified = classifyFourPanels(detected)
  const usedFallback = !classified
  const geo = geometricBoxes(width, height, seamX)
  const mockup3d = mockupColumnBox(width, height, seamX)

  const boxes = {
    mockup3d,
    front: classified?.front ?? geo.front,
    back: classified?.back ?? geo.back,
    sleeveLeft: classified?.sleeveLeft ?? geo.sleeveLeft,
    sleeveRight: classified?.sleeveRight ?? geo.sleeveRight,
  }

  const mockup3dPng = await extractBox(normalized, boxes.mockup3d, width, height, 0)
  const [frontPng, backPng, sleeveLeftPng, sleeveRightPng] = await Promise.all([
    panelPngWithTransparency(normalized, boxes.front, width, height),
    panelPngWithTransparency(normalized, boxes.back, width, height),
    panelPngWithTransparency(normalized, boxes.sleeveLeft, width, height),
    panelPngWithTransparency(normalized, boxes.sleeveRight, width, height),
  ])

  const mockup3dJpeg = await sharp(mockup3dPng).jpeg({ quality: 92, mozjpeg: true }).toBuffer()

  return {
    mockup3dPng,
    frontPng,
    backPng,
    sleeveLeftPng,
    sleeveRightPng,
    mockup3dJpeg,
    meta: {
      sourceWidth: width,
      sourceHeight: height,
      usedFallback,
      panelCountDetected: detected.length,
      seamX,
      mockupWidthRatio: seamX / width,
      boxes: {
        mockup3d: clampBox(boxes.mockup3d, width, height),
        front: clampBox(boxes.front, width, height),
        back: clampBox(boxes.back, width, height),
        sleeveLeft: clampBox(boxes.sleeveLeft, width, height),
        sleeveRight: clampBox(boxes.sleeveRight, width, height),
      },
    },
  }
}

export type PersistCatalogCompositeSplitResult = CatalogCompositeSplitAssets & {
  dir: string
  files: typeof CATALOG_COMPOSITE_SPLIT_FILES
}

/** Lê `ia-resposta-bruta.png` com fallback para `arte.png` na pasta da geração. */
export async function readCatalogCompositeSplitSource(
  dir: string
): Promise<{ buffer: Buffer; filename: string }> {
  for (const filename of CATALOG_COMPOSITE_SPLIT_SOURCE_CANDIDATES) {
    const abs = `${dir}/${filename}`
    try {
      await access(abs)
      return { buffer: await readFile(abs), filename }
    } catch {
      /* próximo candidato */
    }
  }
  throw new Error(
    `Fonte do recorte ausente em ${dir} (esperado ia-resposta-bruta.png ou arte.png).`
  )
}

/**
 * Grava os 5 assets + meta na pasta da geração.
 * Painéis 2D: PNG com fundo transparente. Mockup 3D: coluna esquerda até a
 * costura 3D/2D detectada (boneco frente+verso no mesmo PNG opaco) + `mockup.jpg`.
 * Usado pela pipeline V2/tee e pelo comando `split:composite-assets`.
 */
export async function persistCatalogCompositeSplitAssets(
  dir: string,
  sourcePng: Buffer
): Promise<PersistCatalogCompositeSplitResult> {
  await mkdir(dir, { recursive: true })
  const split = await splitCatalogCompositeAssets(sourcePng)
  const files = CATALOG_COMPOSITE_SPLIT_FILES

  await Promise.all([
    writeFile(`${dir}/${files.mockup3d}`, split.mockup3dPng),
    writeFile(`${dir}/${files.front}`, split.frontPng),
    writeFile(`${dir}/${files.back}`, split.backPng),
    writeFile(`${dir}/${files.sleeveLeft}`, split.sleeveLeftPng),
    writeFile(`${dir}/${files.sleeveRight}`, split.sleeveRightPng),
    writeFile(`${dir}/${files.meta}`, `${JSON.stringify(split.meta, null, 2)}\n`),
    writeFile(`${dir}/mockup.jpg`, split.mockup3dJpeg),
  ])

  return { ...split, dir, files }
}
