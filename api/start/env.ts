/*
|--------------------------------------------------------------------------
| Environment variables service
|--------------------------------------------------------------------------
|
| The `Env.create` method creates an instance of the Env service. The
| service validates the environment variables and also cast values
| to JavaScript data types.
|
*/

import { Env } from '@adonisjs/core/env'

export default await Env.create(new URL('../', import.meta.url), {
  // Node
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.string(),

  // App
  APP_KEY: Env.schema.secret(),
  APP_URL: Env.schema.string({ format: 'url', tld: false }),
  APP_NAME: Env.schema.string(),

  // Session
  SESSION_DRIVER: Env.schema.enum(['cookie', 'memory', 'database'] as const),

  // Database (Lucid): apenas MySQL — ver .env.example
  DB_HOST: Env.schema.string.optional({ format: 'host' }),
  DB_PORT: Env.schema.number.optional(),
  DB_USER: Env.schema.string.optional(),
  DB_PASSWORD: Env.schema.string.optional(),
  DB_DATABASE: Env.schema.string.optional(),

  // Motor de imagem — OpenAI → Gemini → Ideogram (primeira chave preenchida)
  ART_OUTPUT_MODE: Env.schema.enum.optional(['2D', '2d', '3D', '3d'] as const),
  OPENAI_API_KEY: Env.schema.string.optional(),
  OPENAI_IMAGE_MODEL: Env.schema.string.optional(),
  OPENAI_IMAGE_QUALITY: Env.schema.enum.optional(['low', 'medium', 'high', 'auto'] as const),
  OPENAI_IMAGE_INPUT_FIDELITY: Env.schema.enum.optional(['low', 'high'] as const),
  OPENAI_BASE_URL: Env.schema.string.optional(),
  GEMINI_API_KEY: Env.schema.string.optional(),
  GEMINI_IMAGE_MODEL: Env.schema.string.optional(),
  /** @deprecated Use GEMINI_IMAGE_MODEL */
  IMAGE_MOTOR_MODEL: Env.schema.string.optional(),
  GEMINI_IMAGE_ASPECT_RATIO: Env.schema.string.optional(),
  GEMINI_IMAGE_SIZE: Env.schema.enum.optional(['1K', '2K', '4K'] as const),
  /** Fallback quando OpenAI e Gemini estão vazios */
  IDEOGRAM_API_KEY: Env.schema.string.optional(),
  IDEOGRAM_RENDERING_SPEED: Env.schema.enum.optional(['TURBO', 'DEFAULT', 'QUALITY'] as const),
  STABLE_DIFFUSION_API_URL: Env.schema.string.optional(),

  /**
   * Camisa de futebol — true = overlay TTF/compositor local legado.
   * false (padrão) = somente IA gera a arte final.
   */
  JERSEY_LOCAL_PROCESSING: Env.schema.string.optional(),
  /** Demo: sem chaves OpenAI/Gemini, gera painéis locais + compositor (não 503). Padrão: true */
  DEMO_MOCK_IA: Env.schema.string.optional(),

  ENABLE_MOCKUP_EXTRA_ASSETS: Env.schema.string.optional(),
  MOCKUP_ASSET_MAX_FILES: Env.schema.number.optional(),
  MOCKUP_ASSET_MAX_TOTAL_MB: Env.schema.number.optional(),
  MOCKUP_ASSET_EDIT_QUALITY: Env.schema.enum.optional(['low', 'medium', 'high', 'auto'] as const),

  /** Origens permitidas no CORS (produção), separadas por vírgula */
  CORS_ORIGIN: Env.schema.string.optional(),

  /** Seeder do usuário administrador inicial */
  SEED_ADMIN_EMAIL: Env.schema.string.optional(),
  SEED_ADMIN_PASSWORD: Env.schema.string.optional(),
})
