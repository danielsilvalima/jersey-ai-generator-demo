import type { ClientBrief } from '#lib/prompt_builder'
import { hasExplicitPlayerNumber } from '#lib/collar_style'

/**
 * Identity fields for the image motor: only what the user filled in the form.
 * Empty club / number / player name must NOT fall back to TIME / 10 / NOME.
 */
export type JerseyIdentity = {
  team: string
  number: string
  player: string
  sequence: string[]
  quotedSequence: string
}

export function explicitClubName(brief?: ClientBrief): string {
  return brief?.clubName?.trim().toUpperCase() || ''
}

export function explicitPlayerName(brief?: ClientBrief): string {
  return brief?.playerName?.trim().toUpperCase() || ''
}

export function explicitPlayerNumber(brief?: ClientBrief): string {
  if (!hasExplicitPlayerNumber(brief)) return ''
  const raw = brief?.playerNumber?.trim() ?? ''
  return raw.replace(/\D/g, '').slice(0, 2) || raw
}

export function resolveJerseyIdentity(brief?: ClientBrief): JerseyIdentity {
  const team = explicitClubName(brief)
  const number = explicitPlayerNumber(brief)
  const player = explicitPlayerName(brief)
  const sequence = [team, number, player].filter((part) => part.length > 0)
  return {
    team,
    number,
    player,
    sequence,
    quotedSequence: sequence.map((part) => `"${part}"`).join(' → '),
  }
}
