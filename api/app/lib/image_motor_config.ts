import env from '#start/env'

export type ImageMotorProvider = 'openai' | 'gemini' | 'ideogram' | 'mock'

export const DEFAULT_GEMINI_IMAGE_MODEL = 'gemini-2.5-flash-image'
export const DEFAULT_OPENAI_IMAGE_MODEL = 'gpt-image-1.5'
export const DEFAULT_OPENAI_IMAGE_QUALITY = 'medium' as const

export type OpenAIImageQuality = 'low' | 'medium' | 'high' | 'auto'

/** @deprecated Use GEMINI_IMAGE_MODEL — kept as fallback for existing .env */
const LEGACY_GEMINI_MODEL_ENV = 'IMAGE_MOTOR_MODEL'

function readOptionalEnv(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

/**
 * OpenAI → Gemini → Ideogram (primeira chave preenchida no .env).
 */
export function resolveActiveImageMotor(): ImageMotorProvider | null {
  if (readOptionalEnv(env.get('OPENAI_API_KEY'))) return 'openai'
  if (readOptionalEnv(env.get('GEMINI_API_KEY'))) return 'gemini'
  if (readOptionalEnv(env.get('IDEOGRAM_API_KEY'))) return 'ideogram'
  return null
}

export function hasImageMotorConfigured(): boolean {
  return resolveActiveImageMotor() !== null
}

export function resolveGeminiImageModel(): string {
  return (
    readOptionalEnv(env.get('GEMINI_IMAGE_MODEL')) ??
    readOptionalEnv(env.get(LEGACY_GEMINI_MODEL_ENV)) ??
    DEFAULT_GEMINI_IMAGE_MODEL
  )
}

export function resolveOpenAIImageModel(): string {
  return readOptionalEnv(env.get('OPENAI_IMAGE_MODEL')) ?? DEFAULT_OPENAI_IMAGE_MODEL
}

const OPENAI_IMAGE_QUALITIES: OpenAIImageQuality[] = ['low', 'medium', 'high', 'auto']

export function resolveOpenAIImageQuality(): OpenAIImageQuality {
  const configured = readOptionalEnv(env.get('OPENAI_IMAGE_QUALITY'))?.toLowerCase()
  if (configured && OPENAI_IMAGE_QUALITIES.includes(configured as OpenAIImageQuality)) {
    return configured as OpenAIImageQuality
  }
  return DEFAULT_OPENAI_IMAGE_QUALITY
}
