import { mkdir, writeFile } from 'node:fs/promises'
import { createWriteStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const fontsDir = path.join(__dirname, '..', 'assets', 'fonts')

const fonts = [
  {
    name: 'BebasNeue-Regular.ttf',
    url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/bebasneue/BebasNeue-Regular.ttf',
  },
  {
    name: 'Oswald-Bold.ttf',
    url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/oswald/Oswald%5Bwght%5D.ttf',
  },
  {
    name: 'BowlbyOneSC-Regular.ttf',
    url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/bowlbyonesc/BowlbyOneSC-Regular.ttf',
  },
]

async function download(url, dest) {
  const res = await fetch(url)
  if (!res.ok || !res.body) {
    throw new Error(`Falha ao baixar ${url}: ${res.status}`)
  }
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest))
}

await mkdir(fontsDir, { recursive: true })

for (const font of fonts) {
  const dest = path.join(fontsDir, font.name)
  try {
    await download(font.url, dest)
    console.log(`OK ${font.name}`)
  } catch (err) {
    console.warn(`Aviso: ${font.name} — ${err.message}. Tipografia usa fallback bitmap.`)
  }
}

console.log('Fontes em api/assets/fonts (ou fallback bitmap se download falhar).')
