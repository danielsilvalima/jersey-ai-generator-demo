import type { MockupAssetFace } from '#lib/extra_assets/types'

/**
 * Regiões do mockup 3D (frente à esquerda + costas à direita, um frame).
 * Coordenadas normalizadas 0–1. Mangas referem-se ao atleta de FRENTE
 * (viewer left = manga E, viewer right no peito = manga D).
 *
 * Fallback estático — o passe V3 detecta o corpo no crop gerado
 * (`detect_generated_3d_face_regions.ts`) porque o crop inclui banner,
 * texto lateral e folga; estas razões sozinhas colocam Manga E no vazio.
 *
 * Manter espelhado no front: `web/src/lib/extra-assets.ts` → FACE_REGIONS
 * (editor do mockup enviado pelo usuário, não o crop gerado).
 */
export const MOCKUP3D_FACE_REGIONS: Record<
  MockupAssetFace,
  { x: number; y: number; w: number; h: number }
> = {
  /** Metade esquerda — atleta de frente */
  front: { x: 0.02, y: 0.1, w: 0.46, h: 0.82 },
  /** Metade direita — atleta de costas */
  back: { x: 0.52, y: 0.1, w: 0.46, h: 0.82 },
  /**
   * Manga E — manga esquerda do viewer na camisa da frente (chama/punho, não o peito).
   */
  sleeve_l: { x: 0.005, y: 0.28, w: 0.08, h: 0.34 },
  /**
   * Manga D — manga direita do viewer na camisa da frente (vão do meio, não o brasão).
   */
  sleeve_r: { x: 0.415, y: 0.28, w: 0.08, h: 0.34 },
}

export const FACE_REGION_LABELS: Record<MockupAssetFace, string> = {
  front: 'FRENTE',
  back: 'COSTAS',
  sleeve_l: 'MANGA E',
  sleeve_r: 'MANGA D',
}
