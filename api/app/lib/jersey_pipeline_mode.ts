import env from '#start/env'
import { hasImageMotorConfigured } from '#lib/image_motor_config'

const TRUTHY = new Set(['true', '1', 'yes', 'on'])
const FALSY = new Set(['false', '0', 'no', 'off'])

function parseTruthy(value: string | undefined): boolean {
  if (!value) return false
  return TRUTHY.has(value.trim().toLowerCase())
}

/**
 * Habilita processamento local legado (TTF, overlay, composição sem IA, fallback local).
 * Controlado por JERSEY_LOCAL_PROCESSING no .env — padrão: false (somente IA).
 */
export function isJerseyLocalProcessingEnabled(): boolean {
  return parseTruthy(env.get('JERSEY_LOCAL_PROCESSING', 'false'))
}

/**
 * Modo padrão: motor de imagem desenha arte final; backend só recorta/exporta PNG.
 */
export function isAiOnlyJerseyArt(): boolean {
  return !isJerseyLocalProcessingEnabled()
}

/**
 * Demo: sem chaves de motor, gera painéis locais e ainda roda o compositor.
 * DEMO_MOCK_IA omisso ou vazio = true.
 */
export function isDemoMockIaEnabled(): boolean {
  const raw = env.get('DEMO_MOCK_IA', 'true')
  if (!raw || !raw.trim()) return true
  const value = raw.trim().toLowerCase()
  if (FALSY.has(value)) return false
  return true
}

/** Chaves OpenAI/Gemini/Ideogram vazias e DEMO_MOCK_IA ligado → placeholder local. */
export function shouldUseMockImageMotor(): boolean {
  if (hasImageMotorConfigured()) return false
  return isDemoMockIaEnabled()
}

/** Demo: ciclo sports 2D (não catalog_composite 3D). */
export function shouldPreferSports2dCycle(): boolean {
  return isDemoMockIaEnabled() || !hasImageMotorConfigured()
}

/** Tipografia TTF / overlay local mesmo em IA-only quando o mock está ativo. */
export function shouldApplyLocalJerseyCompositor(): boolean {
  return !isAiOnlyJerseyArt() || shouldUseMockImageMotor()
}
