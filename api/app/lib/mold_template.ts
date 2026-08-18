import type { Rect } from '#lib/rgba_bitmap'

/** Chaves alinhadas ao frontend (`criacao-client.tsx`). */
export type MoldPanelKey =
  | 'painel_frente'
  | 'painel_costas'
  | 'painel_gola'
  | 'manga_e'
  | 'manga_d'
  | 'calcao_f'
  | 'calcao_c'

export type MoldPanelsConfig = Partial<Record<MoldPanelKey, boolean>>

export type MoldPanelSpec = {
  key: MoldPanelKey
  label: string
  cmWidth: number
  cmHeight: number
  previewRect: Rect
}

export const PRINT_DPI = 300

export const MOLD_PREVIEW = {
  width: 2400,
  height: 1600,
  bg: { r: 8, g: 8, b: 10 },
  pad: 14,
  bleedPx: 6,
} as const

/**
 * Layout padrão sublimação total (medidas do cliente).
 * Frente 60×78 cm, costas 60×78 cm, mangas 53×24 cm (paisagem).
 */
export const SUBLIMATION_MOLD_V1: MoldPanelSpec[] = [
  {
    key: 'painel_frente',
    label: 'FRENTE - 60X78CM',
    cmWidth: 60,
    cmHeight: 78,
    previewRect: { x: 56, y: 108, w: 720, h: 936 },
  },
  {
    key: 'painel_costas',
    label: 'COSTAS - 60X78CM',
    cmWidth: 60,
    cmHeight: 78,
    previewRect: { x: 808, y: 108, w: 720, h: 936 },
  },
  {
    key: 'painel_gola',
    label: 'GOLA - 40X8CM',
    cmWidth: 40,
    cmHeight: 8,
    previewRect: { x: 56, y: 28, w: 480, h: 72 },
  },
  {
    key: 'manga_e',
    label: 'MANGA ESQUERDA - 53X24CM',
    cmWidth: 53,
    cmHeight: 24,
    previewRect: { x: 1560, y: 108, w: 636, h: 288 },
  },
  {
    key: 'manga_d',
    label: 'MANGA DIREITA - 53X24CM',
    cmWidth: 53,
    cmHeight: 24,
    previewRect: { x: 474, y: 1064, w: 636, h: 288 },
  },
  {
    key: 'calcao_f',
    label: 'CALCAO FRENTE - 40X35CM',
    cmWidth: 40,
    cmHeight: 35,
    previewRect: { x: 56, y: 1100, w: 480, h: 420 },
  },
  {
    key: 'calcao_c',
    label: 'CALCAO COSTAS - 40X35CM',
    cmWidth: 40,
    cmHeight: 35,
    previewRect: { x: 568, y: 1100, w: 480, h: 420 },
  },
]

const DEFAULT_ENABLED: Record<MoldPanelKey, boolean> = {
  painel_frente: true,
  painel_costas: true,
  painel_gola: false,
  manga_e: true,
  manga_d: true,
  calcao_f: false,
  calcao_c: false,
}

export function resolveEnabledPanels(config?: MoldPanelsConfig): MoldPanelSpec[] {
  const flags = { ...DEFAULT_ENABLED, ...config }
  const enabled = SUBLIMATION_MOLD_V1.filter((p) => flags[p.key])
  if (enabled.length === 0) {
    return SUBLIMATION_MOLD_V1.filter((p) => p.key === 'painel_frente' || p.key === 'painel_costas')
  }
  return enabled
}

export function panelSpecByKey(key: MoldPanelKey): MoldPanelSpec | undefined {
  return SUBLIMATION_MOLD_V1.find((p) => p.key === key)
}
