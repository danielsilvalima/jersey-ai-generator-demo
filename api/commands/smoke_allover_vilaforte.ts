import { BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import app from '@adonisjs/core/services/app'
import sharp from 'sharp'
import { composeAiOnlyMotorMold } from '#lib/ai_only_mold'

/**
 * Synthetic Vila Forte all-over sheet + composeAiOnlyMotorMold(artLayout=all_over_pattern).
 * Sources: storage/teste/vila forte fc logo.jpeg (+ mockup ref copy).
 * Out: storage/postprocess-lab/v08-allover-vilaforte/
 *
 * Usage: node ace smoke:allover-vilaforte
 */
export default class SmokeAlloverVilaforte extends BaseCommand {
  static commandName = 'smoke:allover-vilaforte'
  static description =
    'Lab all-over: folha sintética Vila Forte + logo + composeAiOnlyMotorMold(all_over_pattern)'

  static options: CommandOptions = {
    startApp: true,
  }

  async run() {
    const outDir = app.makePath('storage/postprocess-lab/v08-allover-vilaforte')
    const testeDir = app.makePath('storage/teste')
    const logoSrc = path.join(testeDir, 'vila forte fc logo.jpeg')
    const mockupSrc = path.join(testeDir, 'vila forte fc mockup.jpeg')

    await mkdir(outDir, { recursive: true })
    await copyFile(logoSrc, path.join(outDir, '00-source-logo.jpeg'))
    await copyFile(mockupSrc, path.join(outDir, '00-source-mockup-ref.jpeg'))

    const PRIMARY = '#FFFFFF'
    const GREEN = '#0D4A2E'
    const YELLOW = '#E8C021'
    const PX = 20
    const BODY_W = 60 * PX
    const BODY_H = 78 * PX
    const SLEEVE_W = 53 * PX
    const SLEEVE_H = 24 * PX
    const GAP = 24
    const SHEET_W = BODY_W * 2 + GAP * 3
    const SHEET_H = BODY_H + SLEEVE_H + GAP * 3

    const hexRgb = (hex: string) => {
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

    const paintDiagonal = (width: number, height: number) => {
      const data = Buffer.alloc(width * height * 4)
      const bgC = hexRgb(PRIMARY)
      const aC = hexRgb(GREEN)
      const bC = hexRgb(YELLOW)
      const band = Math.max(18, Math.round(width * 0.07))
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) << 2
          const jag = ((x * 7 + y * 3) % 11) - 5
          const slot = Math.floor((x + y + jag) / band) % 4
          const c = slot === 1 || slot === 3 ? aC : slot === 2 ? bC : bgC
          data[i] = c.r
          data[i + 1] = c.g
          data[i + 2] = c.b
          data[i + 3] = 255
        }
      }
      return sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer()
    }

    const backPanel = async () => {
      const svg = `
<svg width="${BODY_W}" height="${BODY_H}" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="${PRIMARY}"/>
  <text x="50%" y="28%" text-anchor="middle" font-family="Arial Black, sans-serif" font-size="${Math.round(BODY_H * 0.055)}" fill="${GREEN}">VILA FORTE</text>
  <text x="50%" y="56%" text-anchor="middle" font-family="Arial Black, sans-serif" font-size="${Math.round(BODY_H * 0.38)}" fill="${GREEN}">10</text>
  <text x="50%" y="86%" text-anchor="middle" font-family="Arial Black, sans-serif" font-size="${Math.round(BODY_H * 0.055)}" fill="${GREEN}">JOGADOR</text>
</svg>`
      return sharp(Buffer.from(svg)).png().toBuffer()
    }

    this.logger.info('Montando folha sintética all-over (4 painéis)…')
    const [front, back, sleeveL, sleeveR] = await Promise.all([
      paintDiagonal(BODY_W, BODY_H),
      backPanel(),
      paintDiagonal(SLEEVE_W, SLEEVE_H),
      paintDiagonal(SLEEVE_W, SLEEVE_H),
    ])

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

    await writeFile(path.join(outDir, '01-synthetic-ia-sheet.png'), sheet)

    const logo = await sharp(await readFile(logoSrc)).png().toBuffer()
    await writeFile(path.join(outDir, '01-logo.png'), logo)

    this.logger.info('composeAiOnlyMotorMold artLayout=all_over_pattern @ 300 DPI…')
    const t0 = Date.now()
    const result = await composeAiOnlyMotorMold(
      sheet,
      { primaria: PRIMARY, secundaria: GREEN, destaque: YELLOW },
      { printShopLogoPng: logo, artLayout: 'all_over_pattern' }
    )
    this.logger.success(`all_over OK em ${((Date.now() - t0) / 1000).toFixed(1)}s`)

    const crest = await composeAiOnlyMotorMold(
      sheet,
      { primaria: PRIMARY, secundaria: GREEN, destaque: YELLOW },
      { printShopLogoPng: logo, artLayout: 'crest_centered' }
    )

    const previewMap: Record<string, { name: string; w: number; h: number }> = {
      painel_frente: { name: 'frente', w: 1200, h: 1560 },
      painel_costas: { name: 'costas', w: 1200, h: 1560 },
      manga_e: { name: 'manga_e', w: 1060, h: 480 },
      manga_d: { name: 'manga_d', w: 1060, h: 480 },
    }

    const meta: { key: string; w?: number; h?: number; bytes: number }[] = []
    for (const { key, buffer } of result.panelPrintPngs) {
      const m = await sharp(buffer).metadata()
      meta.push({ key, w: m.width, h: m.height, bytes: buffer.length })
      await writeFile(path.join(outDir, `${key}-full.png`), buffer)
      const pv = previewMap[key]
      if (pv) {
        const jpg = await sharp(buffer)
          .resize(pv.w, pv.h, { fit: 'fill' })
          .jpeg({ quality: 90 })
          .toBuffer()
        await writeFile(path.join(outDir, `${pv.name}.jpg`), jpg)
      }
    }

    for (const { key, buffer } of crest.panelPrintPngs) {
      if (key !== 'painel_frente') continue
      const jpg = await sharp(buffer)
        .resize(1200, 1560, { fit: 'fill' })
        .jpeg({ quality: 90 })
        .toBuffer()
      await writeFile(path.join(outDir, 'frente-crest_centered-compare.jpg'), jpg)
    }

    await writeFile(
      path.join(outDir, 'meta.json'),
      JSON.stringify(
        {
          version: 'v08-allover-vilaforte',
          artLayout: 'all_over_pattern',
          patternBrief:
            'faixas diagonais irregulares verde escuro e amarelo sobre fundo branco, estilo brush stroke esportivo',
          sources: { logo: logoSrc, mockupRef: mockupSrc },
          panels: meta,
          compare: 'frente-crest_centered-compare.jpg vs frente.jpg',
        },
        null,
        2
      )
    )

    this.logger.info(`Saída: ${outDir}`)
    for (const row of meta) {
      this.logger.info(`  ${row.key}: ${row.w}×${row.h} (${(row.bytes / 1e6).toFixed(1)} MB)`)
    }
  }
}
