import env from '#start/env'

export type ArtEngineMode = '2d' | '3d'

export function resolveArtEngineMode(): ArtEngineMode {
  const raw = env.get('ART_OUTPUT_MODE', '2D')
  return raw.toLowerCase() === '3d' ? '3d' : '2d'
}

export function isPresentation3dMode(): boolean {
  return resolveArtEngineMode() === '3d'
}

