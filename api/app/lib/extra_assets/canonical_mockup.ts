import sharp from 'sharp'

function jerseyPath(cx: number, cy: number, w: number, h: number): string {
  const left = cx - w / 2
  const top = cy - h / 2
  const sleeve = w * 0.28
  return [
    `M ${left + w * 0.22} ${top + h * 0.12}`,
    `L ${left + w * 0.38} ${top + h * 0.08}`,
    `L ${left + w * 0.5} ${top + h * 0.14}`,
    `L ${left + w * 0.62} ${top + h * 0.08}`,
    `L ${left + w * 0.78} ${top + h * 0.12}`,
    `L ${left + w + sleeve * 0.15} ${top + h * 0.28}`,
    `L ${left + w * 0.82} ${top + h * 0.34}`,
    `L ${left + w * 0.86} ${top + h * 0.92}`,
    `L ${left + w * 0.14} ${top + h * 0.92}`,
    `L ${left + w * 0.18} ${top + h * 0.34}`,
    `L ${left - sleeve * 0.15} ${top + h * 0.28}`,
    'Z',
  ].join(' ')
}

/** Guia canônica: frente à esquerda, costas à direita, fundo de estúdio. */
export async function renderCanonicalMockupGuidePng(productType: 'football_kit' | 'normal_shirt'): Promise<Buffer> {
  const width = 1024
  const height = 1024
  const label = productType === 'normal_shirt' ? 'CAMISA NORMAL' : 'CAMISA DE FUTEBOL'
  const svg = `
<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${width}" height="${height}" fill="#1A1A1A"/>
  <text x="512" y="48" fill="#9CA3AF" font-size="22" text-anchor="middle" font-family="Arial">${label} — guia canônica</text>
  <text x="256" y="90" fill="#E5E7EB" font-size="20" text-anchor="middle" font-family="Arial">FRENTE</text>
  <text x="768" y="90" fill="#E5E7EB" font-size="20" text-anchor="middle" font-family="Arial">COSTAS</text>
  <path d="${jerseyPath(256, 560, 340, 720)}" fill="#2A2A2A" stroke="#D4AF37" stroke-width="4"/>
  <path d="${jerseyPath(768, 560, 340, 720)}" fill="#2A2A2A" stroke="#D4AF37" stroke-width="4"/>
  <text x="256" y="980" fill="#6B7280" font-size="16" text-anchor="middle" font-family="Arial">Posicione patrocinador / mascote nesta face</text>
  <text x="768" y="980" fill="#6B7280" font-size="16" text-anchor="middle" font-family="Arial">Posicione patrocinador / mascote nesta face</text>
</svg>`
  return sharp(Buffer.from(svg)).png().toBuffer()
}
