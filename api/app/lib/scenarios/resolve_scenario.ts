/**
 * Resolve scenario from explicit id or legacy knobs (adapter).
 */
import {
  getScenario,
  mergePlugins,
  SCENARIO_A,
  type ScenarioDefinition,
  type ScenarioPlugins,
} from '#lib/scenarios/catalog'
import { isAllOverPattern, normalizeArtLayout } from '#lib/art_layout'
import { teamNameOnFront, type TeamNamePlacement } from '#lib/team_name_placement'

export type ResolveScenarioInput = {
  scenarioId?: string | null
  plugins?: Partial<ScenarioPlugins>
  /** Legacy UI knobs */
  artLayout?: string | null
  teamNamePlacement?: TeamNamePlacement | string | null
}

/**
 * Prefer explicit scenarioId. Else map artLayout + teamNamePlacement → A or B.
 */
export function resolveScenario(input: ResolveScenarioInput): ScenarioDefinition {
  if (input.scenarioId?.trim()) {
    const def = getScenario(input.scenarioId)
    return {
      ...def,
      plugins: mergePlugins(def.plugins, input.plugins),
    }
  }

  const allOver = isAllOverPattern(normalizeArtLayout(input.artLayout))
  const frontName = teamNameOnFront(input.teamNamePlacement)

  let base = SCENARIO_A
  if (allOver || frontName) {
    base = getScenario('B')
  }

  const fromLegacy: Partial<ScenarioPlugins> = {
    allOverPattern: allOver,
    solidFill: !allOver,
    frontTeamName: frontName,
    frontTeamStroke: frontName,
    clientArtHero: !allOver,
    clientCrest: allOver,
  }

  return {
    ...base,
    plugins: mergePlugins(base.plugins, { ...fromLegacy, ...input.plugins }),
  }
}
