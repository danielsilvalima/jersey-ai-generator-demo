import { copyFile, readFile, writeFile, mkdir } from 'node:fs/promises'
import sharp from 'sharp'

/**
 * Fonte correta (orientação ok + glyphs em path): assets/logos/LOGO GAD.svg
 * Gera PNGs usados pelo motor V1.
 */
const SRC = 'assets/logos/LOGO GAD.svg'
const OUT_DIR = 'assets/logos'

await mkdir(OUT_DIR, { recursive: true })

const svgBuf = await readFile(SRC)
// Cópia com nome sem espaço (mais seguro no FS/Windows)
await copyFile(SRC, `${OUT_DIR}/logo-gad.svg`)

async function exportPng(outPath, { w, h, density }) {
  const png = await sharp(svgBuf, { density })
    .resize(w, h, {
      fit: 'contain',
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    })
    .flatten({ background: '#ffffff' })
    .png({ compressionLevel: 6 })
    .toBuffer()
  await writeFile(outPath, png)
  const meta = await sharp(png).metadata()
  console.log(outPath, `${meta.width}x${meta.height}`, `bytes=${png.length}`)
}

// density alto porque o viewBox do SVG é ~26x14 pt
await exportPng(`${OUT_DIR}/gad-sport-logo.png`, { w: 2048, h: 1124, density: 900 })
await exportPng(`${OUT_DIR}/gad-sport-logo-motor.png`, { w: 1024, h: 1024, density: 900 })

console.log('OK — backend lê assets/logos/gad-sport-logo-motor.png')
