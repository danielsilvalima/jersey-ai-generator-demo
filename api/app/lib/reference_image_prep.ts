import sharp from 'sharp'

/** Max edge sent to image motors — keeps uploads small and avoids ECONNRESET on large JSON bodies. */
const MAX_REFERENCE_EDGE = 1024

/**
 * Apenas redimensiona/comprime a referência antes do motor.
 * Sem remoção de fundo — a IA integra a arte (como no Gemini web).
 */
export async function prepareReferenceImageForMotor(referencePng: Buffer): Promise<Buffer> {
  return sharp(referencePng)
    .resize(MAX_REFERENCE_EDGE, MAX_REFERENCE_EDGE, {
      fit: 'inside',
      withoutEnlargement: true,
    })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toBuffer()
}

/**
 * Logo para o motor: amplia e centraliza em canvas branco grande.
 * Logos pequenas (ex.: 200px) somem no meio de mockup/referência — o modelo inventa ícones.
 */
export async function prepareLogoImageForMotor(logoPng: Buffer): Promise<Buffer> {
  const canvas = 1024
  const maxLogoEdge = Math.round(canvas * 0.82)
  const resized = await sharp(logoPng)
    .rotate()
    .resize(maxLogoEdge, maxLogoEdge, {
      fit: 'inside',
      withoutEnlargement: false,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    })
    .ensureAlpha()
    .png()
    .toBuffer()

  return sharp({
    create: {
      width: canvas,
      height: canvas,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite([{ input: resized, gravity: 'center' }])
    .png({ compressionLevel: 6 })
    .toBuffer()
}
