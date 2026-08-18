/**
 * Scenario plugins — combinable composition flags (V2).
 * @see api/docs/PROPOSTA_V2_ARQUITETURA_MODULAR.md
 */

export type ScenarioPlugins = {
  /** Print shop logo on front chest + back above team. Always on for sublimation total. */
  printShopLogo: boolean
  /**
   * Client crest as small chest stamp (wearer-left) — typical with all-over.
   */
  clientCrest: boolean
  /**
   * Client reference as large centered hero art with margins (cenário A).
   * Mutually preferred over tiny crest-only on empty solid fill.
   */
  clientArtHero: boolean
  /** Back TTF: team → number → player. */
  backTypography: boolean
  /** Large horizontal team name on front (diaphragm). */
  frontTeamName: boolean
  /** Halo/stroke on front team name for contrast over pattern. */
  frontTeamStroke: boolean
  /** Full-bleed pattern on front + sleeves (from patternPng). */
  allOverPattern: boolean
  /** Solid primary fill when not using pattern. */
  solidFill: boolean
  /**
   * Back panel stays solid (no all-over behind number).
   * Default ON — PROJECT.md / V2 checklist.
   */
  backClean: boolean
}

export type ProductTemplateId = 'football_jersey_gad_v1'

export type ScenarioDefinition = {
  id: string
  label: string
  description: string
  productTemplate: ProductTemplateId
  plugins: ScenarioPlugins
  /** Expected image-API calls on the happy path. */
  expectedAiImageCalls: number
}

const BASE_ALWAYS: Pick<ScenarioPlugins, 'printShopLogo' | 'backClean'> = {
  printShopLogo: true,
  backClean: true,
}

/** Cenário A — arte/brasão grande + costas tipográficas + logos; sem chamada de imagem. */
export const SCENARIO_A: ScenarioDefinition = {
  id: 'A',
  label: 'Hero crest + back typography',
  description:
    'Solid primary, large centered client art, print-shop logos, back TTF. Zero AI image calls.',
  productTemplate: 'football_jersey_gad_v1',
  plugins: {
    ...BASE_ALWAYS,
    clientCrest: false,
    clientArtHero: true,
    backTypography: true,
    frontTeamName: false,
    frontTeamStroke: false,
    allOverPattern: false,
    solidFill: true,
  },
  expectedAiImageCalls: 0,
}

/** Cenário B — all-over + nome na frente + brasão peito + costas limpas + logos. */
export const SCENARIO_B: ScenarioDefinition = {
  id: 'B',
  label: 'All-over + front team name',
  description:
    'Pattern tile on front/sleeves, chest crest, front team name with stroke, clean back + TTF + logos.',
  productTemplate: 'football_jersey_gad_v1',
  plugins: {
    ...BASE_ALWAYS,
    clientCrest: true,
    clientArtHero: false,
    backTypography: true,
    frontTeamName: true,
    frontTeamStroke: true,
    allOverPattern: true,
    solidFill: false,
  },
  expectedAiImageCalls: 1,
}

export const SCENARIO_CATALOG: Record<string, ScenarioDefinition> = {
  A: SCENARIO_A,
  B: SCENARIO_B,
  a: SCENARIO_A,
  b: SCENARIO_B,
}

export function getScenario(id: string): ScenarioDefinition {
  const hit = SCENARIO_CATALOG[id.trim()]
  if (!hit) {
    throw new Error(`Unknown scenario "${id}". Known: A, B`)
  }
  return hit
}

export function mergePlugins(
  base: ScenarioPlugins,
  overrides?: Partial<ScenarioPlugins>
): ScenarioPlugins {
  if (!overrides) return { ...base }
  return { ...base, ...overrides }
}
