import { access, readFile } from 'node:fs/promises'
import app from '@adonisjs/core/services/app'
import { normalizeCollarStyle } from '#lib/collar_style'
import { ImageGenerationError } from '#services/art_image_service'

export const MOCKUP_BG_DIR = 'assets/mockup-bg'

/** Banner text already baked into each PNG (for prompts / logging). */
export const COLLAR_BANNER_LABEL: Record<string, string> = {
  gola_classica: 'CAMISA CLÁSSICA',
  gola_v: 'CAMISA GOLA V',
  gola_padre: 'CAMISA PADRE',
  gola_polo: 'CAMISA POLO',
  gola_italiana: 'CAMISA ITALIANA',
  gola_canoa: 'CAMISA CANOA',
}

export function resolveMockupBackgroundRelPath(shirtModel: string): string {
  const collar = normalizeCollarStyle(shirtModel)
  return `${MOCKUP_BG_DIR}/fundo-${collar}.png`
}

export function resolveCollarBannerLabel(shirtModel: string): string {
  const collar = normalizeCollarStyle(shirtModel)
  return COLLAR_BANNER_LABEL[collar] ?? COLLAR_BANNER_LABEL.gola_classica
}

/**
 * Fundo fixo do mockup 3D por tipo de gola — não depende do upload do usuário.
 * Fonte: assets/mockup-bg/fundo-gola_*.png
 */
export async function loadFixedMockupBackground(shirtModel: string): Promise<Buffer> {
  const relPath = resolveMockupBackgroundRelPath(shirtModel)
  const absPath = app.makePath(relPath)
  try {
    await access(absPath)
  } catch {
    throw new ImageGenerationError(
      `Fundo do mockup 3D não encontrado em ${relPath}.`,
      500,
      'mockup_bg_missing'
    )
  }

  return readFile(absPath)
}
