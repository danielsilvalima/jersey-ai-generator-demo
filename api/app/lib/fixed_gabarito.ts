import { access, readFile } from 'node:fs/promises'
import app from '@adonisjs/core/services/app'
import { ImageGenerationError } from '#services/art_image_service'

export const FIXED_GABARITO_REL_PATH = 'assets/gabarito/gabarito.jpg'

/**
 * Gabarito técnico fixo da estamparia — não vem do upload do usuário.
 * Enviado ao motor como gabarito.jpg (nome canônico do prompt V1).
 */
export async function loadFixedGabaritoImage(): Promise<Buffer> {
  const absPath = app.makePath(FIXED_GABARITO_REL_PATH)
  try {
    await access(absPath)
  } catch {
    throw new ImageGenerationError(
      `Gabarito fixo não encontrado em ${FIXED_GABARITO_REL_PATH}. Coloque gabarito.jpg em assets/gabarito/.`,
      500,
      'gabarito_missing'
    )
  }

  return readFile(absPath)
}
