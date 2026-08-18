import { readFile, writeFile } from 'node:fs/promises'
import { decode as decodeJpeg, encode as encodeJpeg } from 'jpeg-js'
import { PNG } from 'pngjs'
import ArtGeneration from '#models/art_generation'
import type { BrandPalette } from '#models/art_generation'
import { palettePromptLine } from '#lib/brand_palette'
import { silkScreenImageDirectives } from '#lib/art_image_prompt_brief'
import { composeTwoPanelTextureFromPrompt } from '#lib/flat_art_composer'
import type { ClientBrief } from '#lib/prompt_builder'
import type { MoldPanelsConfig } from '#lib/mold_template'
import GenerationPipelineService from '#services/generation_pipeline_service'

const INK = { r: 15, g: 23, b: 42 }
const MIST = { r: 248, g: 250, b: 252 }
const NEON = { r: 249, g: 115, b: 22 }
const CYAN = { r: 34, g: 211, b: 238 }
const SHADOW = { r: 12, g: 10, b: 14 }

/** PRNG determinístico para ruído “grunge” reproduzível. */
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function clamp255(n: number) {
  return Math.max(0, Math.min(255, Math.round(n)))
}

/** Grade 5×7 (largura × altura), só '0' e '1'. */
const GLYPHS: Record<string, string[]> = {
  '0': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  '2': ['11111', '00001', '01110', '10000', '11111', '00000', '00000'],
  '5': ['11111', '10000', '11110', '00001', '11111', '00000', '00000'],
  'A': ['01110', '10001', '11111', '10001', '10001', '00000', '00000'],
  'C': ['01111', '10000', '10000', '10000', '01111', '00000', '00000'],
  'E': ['11111', '10000', '11110', '10000', '11111', '00000', '00000'],
  'F': ['11111', '10000', '11100', '10000', '10000', '00000', '00000'],
  'H': ['10001', '10001', '11111', '10001', '10001', '00000', '00000'],
  'I': ['01110', '00100', '00100', '00100', '01110', '00000', '00000'],
  'L': ['10000', '10000', '10000', '10000', '11111', '00000', '00000'],
  'N': ['10001', '11001', '10101', '10011', '10001', '00000', '00000'],
  'O': ['01110', '10001', '10001', '10001', '01110', '00000', '00000'],
  'R': ['11110', '10001', '11110', '10100', '10001', '00000', '00000'],
  'T': ['11111', '00100', '00100', '00100', '00100', '00000', '00000'],
}

function drawGlyph(
  data: Uint8Array,
  width: number,
  height: number,
  glyph: string[],
  ox: number,
  oy: number,
  scale: number,
  fill: { r: number; g: number; b: number },
  shadow: { r: number; g: number; b: number }
) {
  const gh = glyph.length
  const gw = glyph[0]?.length ?? 0
  const shadowDx = Math.max(1, Math.round(scale * 0.35))
  const shadowDy = Math.max(1, Math.round(scale * 0.35))
  for (let pass = 0; pass < 2; pass++) {
    const dx = pass === 0 ? shadowDx : 0
    const dy = pass === 0 ? shadowDy : 0
    const c = pass === 0 ? shadow : fill
    for (let row = 0; row < gh; row++) {
      const line = glyph[row] ?? ''
      for (let col = 0; col < gw; col++) {
        if (line[col] !== '1') continue
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const x = ox + col * scale + sx + dx
            const y = oy + row * scale + sy + dy
            if (x < 0 || y < 0 || x >= width || y >= height) continue
            const i = (width * y + x) << 2
            data[i] = c.r
            data[i + 1] = c.g
            data[i + 2] = c.b
            data[i + 3] = 255
          }
        }
      }
    }
  }
}

function drawString(
  data: Uint8Array,
  width: number,
  height: number,
  text: string,
  ox: number,
  oy: number,
  scale: number
) {
  let x = ox
  for (const ch of text) {
    if (ch === ' ') {
      x += 3 * scale
      continue
    }
    const key = /[0-9]/.test(ch) ? ch : ch.toUpperCase()
    const g = GLYPHS[key]
    if (!g) {
      x += 6 * scale
      continue
    }
    drawGlyph(data, width, height, g, x, oy, scale, MIST, SHADOW)
    x += (g[0].length + 1) * scale
  }
}

/** Traços diagonais / “spray” leve para sensação graffiti (MVP). */
function drawUrbanAccents(data: Uint8Array, width: number, height: number, rand: () => number) {
  const strokes = 14
  for (let k = 0; k < strokes; k++) {
    const useNeon = rand() > 0.45
    const c = useNeon ? NEON : CYAN
    const x0 = Math.floor(rand() * width * 0.85)
    const y0 = Math.floor(rand() * height * 0.55)
    const len = 40 + Math.floor(rand() * 120)
    const ang = rand() * Math.PI * 0.35 + Math.PI * 0.15
    const x1 = Math.floor(x0 + Math.cos(ang) * len)
    const y1 = Math.floor(y0 + Math.sin(ang) * len)
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) + 1
    for (let t = 0; t <= steps; t++) {
      const x = Math.floor(x0 + ((x1 - x0) * t) / steps)
      const y = Math.floor(y0 + ((y1 - y0) * t) / steps)
      if (x < 0 || y < 0 || x >= width || y >= height) continue
      const i = (width * y + x) << 2
      data[i] = Math.round((data[i] + c.r) / 2)
      data[i + 1] = Math.round((data[i + 1] + c.g) / 2)
      data[i + 2] = Math.round((data[i + 2] + c.b) / 2)
      data[i + 3] = 255
    }
  }
}

function tintStreetGrunge(
  data: Uint8Array,
  width: number,
  height: number,
  seed: number,
  hasAlpha: boolean
) {
  const rand = mulberry32(seed)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (width * y + x) << 2
      const a = hasAlpha ? data[i + 3] : 255
      if (hasAlpha && a < 8) continue
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const l = (r + g + b) / (3 * 255)
      const inkMix = 0.25 + (1 - l) * 0.35
      let nr = r * (1 - inkMix) + INK.r * inkMix
      let ng = g * (1 - inkMix) + INK.g * inkMix
      let nb = b * (1 - inkMix) + INK.b * inkMix
      const pop = l > 0.55 ? 0.22 : 0.1
      nr = nr * (1 - pop) + NEON.r * pop
      ng = ng * (1 - pop) + NEON.g * pop
      nb = nb * (1 - pop) + NEON.b * pop
      const nudge = (rand() - 0.5) * 32 * (0.3 + l * 0.45)
      nr = clamp255(nr + nudge + (1 - l) * 14)
      ng = clamp255(ng + nudge * 0.55 + (1 - l) * 10)
      nb = clamp255(nb + nudge * 0.35)
      const mistLift = (1 - l) * 16
      nr = clamp255(nr + mistLift * 0.4)
      ng = clamp255(ng + mistLift * 0.45)
      nb = clamp255(nb + mistLift * 0.5)
      data[i] = nr
      data[i + 1] = ng
      data[i + 2] = nb
      if (!hasAlpha) data[i + 3] = 255
    }
  }
}

function processPng(buffer: Buffer, seed: number): Buffer {
  const png = PNG.sync.read(buffer)
  const { width, height, data } = png
  const copy = Buffer.from(data)
  tintStreetGrunge(copy, width, height, seed, true)
  drawUrbanAccents(copy, width, height, mulberry32(seed + 7))
  const phrase = 'FOCO 2025'
  const scale = Math.max(3, Math.floor(Math.min(width, height) / 90))
  const totalW =
    phrase.split('').reduce((acc, ch) => {
      if (ch === ' ') return acc + 3 * scale
      const key = /[0-9]/.test(ch) ? ch : ch.toUpperCase()
      const g = GLYPHS[key]
      return acc + (g ? (g[0].length + 1) * scale : 6 * scale)
    }, 0) - scale
  const ox = Math.floor((width - totalW) * 0.5)
  const oy = height - Math.floor(height * 0.16)
  drawString(copy, width, height, phrase, ox, oy, scale)
  png.data = copy
  return PNG.sync.write(png)
}

function processJpeg(buffer: Buffer, seed: number): Buffer {
  const raw = decodeJpeg(buffer, { useTArray: true })
  const { width, height, data } = raw
  const rgba = Buffer.from(data)
  tintStreetGrunge(rgba, width, height, seed + 101, false)
  drawUrbanAccents(rgba, width, height, mulberry32(seed + 17))
  const phrase = 'FOCO 2025'
  const scale = Math.max(2, Math.floor(Math.min(width, height) / 100))
  const totalW =
    phrase.split('').reduce((acc, ch) => {
      if (ch === ' ') return acc + 3 * scale
      const key = /[0-9]/.test(ch) ? ch : ch.toUpperCase()
      const g = GLYPHS[key]
      return acc + (g ? (g[0].length + 1) * scale : 6 * scale)
    }, 0) - scale
  const ox = Math.floor((width - totalW) * 0.5)
  const oy = height - Math.floor(height * 0.12)
  drawString(rgba, width, height, phrase, ox, oy, scale)
  return Buffer.from(encodeJpeg({ data: rgba, width, height }, 90).data)
}

export function buildSimulatedEnrichedPrompt(
  prompt: string,
  style: string,
  shirtModel: string,
  palette: BrandPalette
): string {
  return [
    '[Resposta simulada do motor de IA — integração MVP]',
    ...silkScreenImageDirectives(),
    '',
    'Brief interpretado: estampa streetwear para serigrafia — energia de competição, superação e foco; ícone ou composição forte no peito (não padrão abstrato de fundo de tela cheia).',
    'Direção visual: alto contraste, leitura rápida à distância; pode sugerir graffiti/urbano com formas simplificadas e contornos claros (sem figura humana reconhecível).',
    'Produção: priorizar motivo isolado com transparência ao redor, margens seguras de estampa; se usar textura, que ainda separe bem em malha (evitar “ruído” microscópico).',
    '',
    `— Prompt original: ${prompt}`,
    `— Estilo declarado: ${style}`,
    `— Modelo de camiseta: ${shirtModel}`,
    `— Paleta: ${palettePromptLine(palette, 'pt')}.`,
  ].join('\n')
}

export default class SimulatedIaAssetsService {
  /**
   * Painéis 2D locais (frente/costas) quando o motor de IA está vazio.
   * O compositor de futebol (tipografia) continua no sports_generation_cycle.
   */
  static composeSportsPlaceholderPng(
    prompt: string,
    palette: BrandPalette,
    brief?: ClientBrief,
    moldPanels?: MoldPanelsConfig
  ): Buffer {
    return composeTwoPanelTextureFromPrompt(prompt, palette, brief, moldPanels)
  }

  /**
   * Lê arte.png / mockup.jpg da geração, aplica tratamento “simulado” de IA e grava de volta.
   */
  static async rewriteAssetsFromDisk(generationId: number): Promise<void> {
    const gen = await ArtGeneration.find(generationId)
    if (!gen) {
      throw new Error(`Geração ${generationId} não encontrada no banco.`)
    }
    await GenerationPipelineService.seedArtifactsIfMissing(generationId, gen.brandPalette)
    const relDir = `uploads/generations/${generationId}`
    const artAbs = GenerationPipelineService.resolvePath(`${relDir}/arte.png`)
    const mockAbs = GenerationPipelineService.resolvePath(`${relDir}/mockup.jpg`)
    const pngBuf = await readFile(artAbs)
    const jpgBuf = await readFile(mockAbs)
    const outPng = processPng(pngBuf, generationId * 9973)
    const outJpg = processJpeg(jpgBuf, generationId * 7919)
    await writeFile(artAbs, outPng)
    await writeFile(mockAbs, outJpg)
  }

  static applySimulatedRecord(generation: ArtGeneration): void {
    const prompt =
      'Estampa de camiseta para serigrafia, estilo streetwear/grafite urbano: tema superação, foco e determinação. Motivo central no peito, fundo transparente fora da arte, traços e letras legíveis em malha; composição forte e motivacional para interclasse 2025 (não quadrado de pôster cobrindo o arquivo todo).'

    generation.prompt = prompt
    generation.style = 'streetwear'
    generation.shirtModel = 'oversized'
    generation.brandPalette = {
      primaria: '#0F172A',
      secundaria: '#F8FAFC',
      destaque: '#F97316',
    }
    generation.enrichedPrompt = buildSimulatedEnrichedPrompt(
      prompt,
      generation.style,
      generation.shirtModel,
      generation.brandPalette
    )
    generation.status = 'approved'
    const relDir = `uploads/generations/${generation.id}`
    generation.artPngPath = `${relDir}/arte.png`
    generation.mockupJpgPath = `${relDir}/mockup.jpg`
  }
}
