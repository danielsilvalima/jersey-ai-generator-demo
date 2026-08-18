import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import type { GenerationStepKey, GenerationStepStatus } from '#lib/extra_assets/types'
import ArtGeneration from '#models/art_generation'

export default class ArtGenerationStep extends BaseModel {
  static table = 'art_generation_steps'

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare generationId: number

  @column()
  declare stepKey: GenerationStepKey

  @column()
  declare status: GenerationStepStatus

  @column()
  declare inputHash: string | null

  @column()
  declare outputPath: string | null

  @column()
  declare provider: string | null

  @column()
  declare model: string | null

  @column()
  declare attempts: number

  @column()
  declare durationMs: number | null

  @column()
  declare errorCode: string | null

  @column({
    prepare: (value: Record<string, unknown> | null) => (value ? JSON.stringify(value) : null),
    consume: (value: string | Record<string, unknown> | null) =>
      value === null || value === undefined
        ? null
        : typeof value === 'string'
          ? (JSON.parse(value) as Record<string, unknown>)
          : value,
  })
  declare metadata: Record<string, unknown> | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @belongsTo(() => ArtGeneration)
  declare generation: BelongsTo<typeof ArtGeneration>
}
