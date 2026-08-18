/**
 * Lab: Vila Forte all-over postprocess smoke.
 *
 * Builds a synthetic 4-panel AI sheet (diagonal pattern from brand colors),
 * overlays print-shop logo via composeAiOnlyMotorMold(artLayout=all_over_pattern),
 * writes to storage/postprocess-lab/v08-allover-vilaforte/
 *
 * Usage (from api/):
 *   node scripts/lab_allover_vilaforte.mjs
 */
import { mkdir, writeFile, readFile, copyFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import sharp from 'sharp'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const require = createRequire(import.meta.url)

// Prefer compiled JS if present (ace build); else we inline compose via dynamic import after tsx.
const OUT = path.join(ROOT, 'storage/postprocess-lab/v08-allover-vilaforte')
const TESTE = path.join(ROOT, 'storage/teste')
const LOGO_SRC = path.join(TESTE, 'vila forte fc logo.jpeg')
const MOCKUP_SRC = path.join(TESTE, 'vila forte fc mockup.jpeg')

const PRIMARY = '#FFFFFF'
const GREEN = '#0D4A2E'
const YELLOW = '#E8C021'

const PX = 20 // preview px/cm
const BODY_W = 60 * PX
const BODY_H = 78 * PX
const SLEEVE_W = 53 * PX
const SLEEVE_H = 24 * PX
const GAP = 24
const SHEET_W = BODY_W * 2 + GAP * 3
const SHEET_H = BODY_H + SLEEVE_H + GAP * 3

function hexRgb(hex) {
  const h = hex.replace('#', '')
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h
  const n = Number.parseInt(full, 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

/** Jagged diagonal stripes (Vila Forte-like) into raw RGBA buffer. */
function paintDiagonalPattern(width, height, { bg, inkA, inkB }) {
  const data = Buffer.alloc(width * height * 4)
  const bgC = hexRgb(bg)
  const aC = hexRgb(inkA)
  const bC = hexRgb(inkB)
  const band = Math.max(18, Math.round(width * 0.07))

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) << 2
      // Diagonal with slight jaggedness
      const jag = ((x * 7 + y * 3) % 11) - 5
      const t = x + y + jag
      const slot = Math.floor(t / band) % 4
      let c = bgC
      if (slot === 1) c = aC
      else if (slot === 2) c = bC
      else if (slot === 3) c = aC
      data[i] = c.r
      data[i + 1] = c.g
      data[i + 2] = c.b
      data[i + 3] = 255
    }
  }
  return data
}

async function panelPng(width, height, mode) {
  if (mode === 'back') {
    // Clean primary for typography zone — solid white + dark green text blocks
    const svg = `
<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="${PRIMARY}"/>
  <text x="50%" y="28%" text-anchor="middle" font-family="Arial Black, sans-serif" font-size="${Math.round(height * 0.055)}" fill="${GREEN}">VILA FORTE</text>
  <text x="50%" y="56%" text-anchor="middle" font-family="Arial Black, sans-serif" font-size="${Math.round(height * 0.38)}" fill="${GREEN}">10</text>
  <text x="50%" y="86%" text-anchor="middle" font-family="Arial Black, sans-serif" font-size="${Math.round(height * 0.055)}" fill="${GREEN}">JOGADOR</text>
</svg>`
    return sharp(Buffer.from(svg)).png().toBuffer()
  }

  const data = paintDiagonalPattern(width, height, {
    bg: PRIMARY,
    inkA: GREEN,
    inkB: YELLOW,
  })
  return sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer()
}

async function buildSyntheticSheet() {
  const front = await panelPng(BODY_W, BODY_H, 'front')
  const back = await panelPng(BODY_W, BODY_H, 'back')
  const sleeveL = await panelPng(SLEEVE_W, SLEEVE_H, 'sleeve')
  const sleeveR = await panelPng(SLEEVE_W, SLEEVE_H, 'sleeve')

  const sheet = await sharp({
    create: {
      width: SHEET_W,
      height: SHEET_H,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 255 },
    },
  })
    .composite([
      { input: front, left: GAP, top: GAP },
      { input: back, left: GAP * 2 + BODY_W, top: GAP },
      { input: sleeveL, left: GAP, top: GAP * 2 + BODY_H },
      { input: sleeveR, left: GAP * 2 + BODY_W, top: GAP * 2 + BODY_H },
    ])
    .png()
    .toBuffer()

  return sheet
}

async function loadCompose() {
  try {
    const mod = await import('../build/app/lib/ai_only_mold.js')
    return mod.composeAiOnlyMotorMold
  } catch {
    // Fallback: run via ace-compiled path not ready — use child process note
    return null
  }
}

async function main() {
  await mkdir(OUT, { recursive: true })
  await copyFile(LOGO_SRC, path.join(OUT, '00-source-logo.jpeg'))
  await copyFile(MOCKUP_SRC, path.join(OUT, '00-source-mockup-ref.jpeg'))

  console.log('Building synthetic all-over 4-panel sheet…')
  const sheet = await buildSyntheticSheet()
  await writeFile(path.join(OUT, '01-synthetic-ia-sheet.png'), sheet)

  const logo = await sharp(await readFile(LOGO_SRC)).png().toBuffer()
  await writeFile(path.join(OUT, '01-logo.png'), logo)

  const compose = await loadCompose()
  if (!compose) {
    console.log('build/ not found — compiling with node ace build is required for full mold.')
    console.log('Writing sheet + logo only. Run: node ace smoke:ai-only-mold-allover')
    await writeFile(
      path.join(OUT, 'meta.json'),
      JSON.stringify(
        {
          version: 'v08-allover-vilaforte',
          artLayout: 'all_over_pattern',
          note: 'Sheet synthesized; run ace command for composeAiOnlyMotorMold',
          primary: PRIMARY,
          green: GREEN,
          yellow: '#E8C021',
        },
        null,
        2
      )
    )
    return
  }

  console.log('composeAiOnlyMotorMold artLayout=all_over_pattern…')
  const result = await compose(
    sheet,
    { primaria: PRIMARY, secundaria: GREEN, destaque: '#E8C021' },
    { printShopLogoPng: logo, artLayout: 'all_over_pattern' }
  )

  const previewMap = {
    painel_frente: { name: 'frente', w: 1200, h: 1560 },
    painel_costas: { name: 'costas', w: 1200, h: 1560 },
    manga_e: { name: 'manga_e', w: 1060, h: 480 },
    manga_d: { name: 'manga_d', w: 1060, h: 480 },
  }

  const meta = []
  for (const { key, buffer } of result.panelPrintPngs) {
    const m = await sharp(buffer).metadata()
    meta.push({ key, w: m.width, h: m.height, bytes: buffer.length })
    await writeFile(path.join(OUT, `${key}-full.png`), buffer)
    const pv = previewMap[key]
    if (pv) {
      const jpg = await sharp(buffer)
        .resize(pv.w, pv.h, { fit: 'fill' })
        .jpeg({ quality: 90 })
        .toBuffer()
      await writeFile(path.join(OUT, `${pv.name}.jpg`), jpg)
    }
  }

  // Crest comparison
  const crest = await compose(
    sheet,
    { primaria: PRIMARY, secundaria: GREEN, destaque: '#E8C021' },
    { printShopLogoPng: logo, artLayout: 'crest_centered' }
  )
  for (const { key, buffer } of crest.panelPrintPngs) {
    if (key !== 'painel_frente') continue
    const jpg = await sharp(buffer)
      .resize(1200, 1560, { fit: 'fill' })
      .jpeg({ quality: 90 })
      .toBuffer()
    await writeFile(path.join(OUT, 'frente-crest_centered-compare.jpg'), jpg)
  }

  await writeFile(
    path.join(OUT, 'meta.json'),
    JSON.stringify(
      {
        version: 'v08-allover-vilaforte',
        artLayout: 'all_over_pattern',
        patternBrief:
          'faixas diagonais irregulares verde escuro e amarelo sobre fundo branco, estilo brush stroke esportivo',
        sources: { logo: LOGO_SRC, mockupRef: MOCKUP_SRC },
        panels: meta,
      },
      null,
      2
    )
  )

  console.log('OK →', OUT)
  for (const row of meta) {
    console.log(`  ${row.key}: ${row.w}×${row.h}`)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
