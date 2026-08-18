import { writeFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'assets', 'logos')

/**
 * Fonte original do cliente ~55×30 px — inutilizável para o motor.
 * Recriação vetorial aproximada da marca GAD SPORT para testes V1.
 */
const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="1200" viewBox="0 0 2048 1200">
  <rect width="2048" height="1200" fill="#ffffff"/>
  <g fill="#0a0a0a" transform="translate(280,120) scale(1.15)">
    <!-- grossos à esquerda, pontas à direita (como o original) -->
    <path d="M40 40 C300 20 600 70 900 210 C740 150 500 90 240 95 C160 98 100 80 40 40 Z"/>
    <path d="M20 165 C280 145 590 200 930 360 C760 285 500 215 220 220 C140 222 75 198 20 165 Z"/>
    <path d="M0 300 C260 280 580 340 960 520 C770 430 480 350 200 355 C115 357 50 330 0 300 Z"/>
  </g>
  <text
    x="1024"
    y="1000"
    text-anchor="middle"
    font-family="Arial Black, Impact, Arial, Helvetica, sans-serif"
    font-size="176"
    font-style="italic"
    font-weight="900"
    fill="#0a0a0a"
    letter-spacing="10"
  >GAD SPORT</text>
</svg>`

await mkdir(outDir, { recursive: true })
await writeFile(join(outDir, 'gad-sport-logo.svg'), svg)

const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 6 }).toBuffer()
await writeFile(join(outDir, 'gad-sport-logo.png'), png)

const motor = await sharp(png)
  .resize(1024, 1024, {
    fit: 'contain',
    background: { r: 255, g: 255, b: 255, alpha: 1 },
  })
  .png()
  .toBuffer()
await writeFile(join(outDir, 'gad-sport-logo-motor.png'), motor)

const meta = await sharp(png).metadata()
console.log(
  `OK assets/logos/gad-sport-logo.png ${meta.width}x${meta.height} bytes=${png.length} motor=${motor.length}`
)
