/**
 * Where to place the club/team name on the jersey panels.
 * Front = large horizontal text at diaphragm height.
 * Back = above the player number (standard football layout).
 */

export const TEAM_NAME_PLACEMENTS = ['front', 'back', 'both'] as const

export type TeamNamePlacement = (typeof TEAM_NAME_PLACEMENTS)[number]

export function normalizeTeamNamePlacement(value: unknown): TeamNamePlacement {
  if (value === 'front' || value === 'both') return value
  return 'back'
}

export function teamNameOnFront(placement?: TeamNamePlacement | string | null): boolean {
  const p = normalizeTeamNamePlacement(placement)
  return p === 'front' || p === 'both'
}

export function teamNameOnBack(placement?: TeamNamePlacement | string | null): boolean {
  const p = normalizeTeamNamePlacement(placement)
  return p === 'back' || p === 'both'
}

/** Front team name — large, centered at diaphragm (gabarito / PROJECT). */
export const FRONT_TEAM_NAME = {
  centerYRatio: 0.46,
  maxWidthRatio: 0.82,
  /** ~9–11% of panel height — dominante no peito. */
  maxHeightRatio: 0.1,
} as const

export function buildHorizontalTypographyRule(): string {
  return [
    'TYPOGRAPHY BASELINE (ABSOLUTE PRIORITY):',
    'All team names, player names and numbers MUST be drawn on a STRAIGHT HORIZONTAL baseline.',
    'Forbidden: curved text, arched text, circular text, wavy baselines, text-on-path, bent letters.',
    'Each line of text is a flat horizontal row. Multi-line names are stacked horizontally-centered lines — never arched.',
  ].join(' ')
}

export function buildTeamNamePlacementPrompt(
  placement: TeamNamePlacement,
  club: string
): string {
  const name = club.trim().toUpperCase()
  if (!name) {
    return [
      buildHorizontalTypographyRule(),
      'Do NOT print a placeholder team name (no "TEAM NAME" / "TIME").',
      'FRONT panel: do NOT print a team/club name as typography.',
      'BACK panel: do NOT print a team/club name.',
    ].join(' ')
  }

  const parts: string[] = [
    buildHorizontalTypographyRule(),
    `TEAM NAME PLACEMENT MODE: ${placement}.`,
  ]

  if (teamNameOnFront(placement)) {
    parts.push(
      `FRONT panel: print "${name}" as LARGE straight horizontal typography across the diaphragm (~46% from panel top),`,
      'width up to ~82% of the panel, bold athletic font, perfectly horizontal baseline — dominant chest text.',
      'Do NOT curve or arch the front team name.'
    )
  } else {
    parts.push('FRONT panel: do NOT print the team/club name as typography (crest stamp may still appear).')
  }

  if (teamNameOnBack(placement)) {
    parts.push(
      `BACK panel: print "${name}" as straight horizontal typography above the player number.`,
      'Do NOT curve or arch the back team name.'
    )
  } else {
    parts.push(
      'BACK panel: do NOT print the team/club name — only player number and player name (plus optional print-shop logo above).'
    )
  }

  return parts.join(' ')
}
