import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import type { ClientBrief } from '#lib/prompt_builder'
import type { MoldPanelsConfig } from '#lib/mold_template'
import type { ElementPositions, StoredReference } from '#lib/reference_overlay'
import type { ExtraAssetsDocumentV1 } from '#lib/extra_assets/types'
import User from '#models/user'

export type BrandPalette = {
  primaria: string
  secundaria: string
  /** Opcional — quando ausente, composição usa apenas primária/secundária. */
  destaque?: string
}

export default class ArtGeneration extends BaseModel {
  static table = 'art_generations'

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare userId: number

  @column()
  declare prompt: string

  @column()
  declare enrichedPrompt: string | null

  @column()
  declare style: string

  @column()
  declare shirtModel: string

  @column({
    prepare: (value: BrandPalette) => JSON.stringify(value),
    consume: (value: string | BrandPalette) =>
      typeof value === 'string' ? (JSON.parse(value) as BrandPalette) : value,
  })
  declare brandPalette: BrandPalette

  @column({
    prepare: (value: ClientBrief | null) => (value ? JSON.stringify(value) : null),
    consume: (value: string | ClientBrief | null) =>
      value === null || value === undefined
        ? null
        : typeof value === 'string'
          ? (JSON.parse(value) as ClientBrief)
          : value,
  })
  declare clientBrief: ClientBrief | null

  @column({
    prepare: (value: ElementPositions | null) => (value ? JSON.stringify(value) : null),
    consume: (value: string | ElementPositions | null) =>
      value === null || value === undefined
        ? null
        : typeof value === 'string'
          ? (JSON.parse(value) as ElementPositions)
          : value,
  })
  declare elementPositions: ElementPositions | null

  @column({
    prepare: (value: MoldPanelsConfig | null) => (value ? JSON.stringify(value) : null),
    consume: (value: string | MoldPanelsConfig | null) =>
      value === null || value === undefined
        ? null
        : typeof value === 'string'
          ? (JSON.parse(value) as MoldPanelsConfig)
          : value,
  })
  declare moldPanels: MoldPanelsConfig | null

  @column()
  declare moldOnly: boolean | null

  /** crest_centered | all_over_pattern */
  @column()
  declare artLayout: string | null

  @column()
  declare patternBrief: string | null

  /** front | back | both — onde desenhar o nome do time */
  @column()
  declare teamNamePlacement: string | null

  /** catalog_composite_v1 | catalog_composite_v2 | catalog_composite_tee_v2 | legacy | null */
  @column()
  declare outputMode: string | null

  @column({
    prepare: (value: StoredReference[] | null) => (value ? JSON.stringify(value) : null),
    consume: (value: string | StoredReference[] | null) =>
      value === null || value === undefined
        ? null
        : typeof value === 'string'
          ? (JSON.parse(value) as StoredReference[])
          : value,
  })
  declare referenceFiles: StoredReference[] | null

  @column({
    prepare: (value: StoredReference | null) => (value ? JSON.stringify(value) : null),
    consume: (value: string | StoredReference | null) =>
      value === null || value === undefined
        ? null
        : typeof value === 'string'
          ? (JSON.parse(value) as StoredReference)
          : value,
  })
  declare printShopLogoFile: StoredReference | null

  @column({
    columnName: 'mockup3d_reference_file',
    serializeAs: 'mockup3dReferenceFile',
    prepare: (value: StoredReference | null) => (value ? JSON.stringify(value) : null),
    consume: (value: string | StoredReference | null) =>
      value === null || value === undefined
        ? null
        : typeof value === 'string'
          ? (JSON.parse(value) as StoredReference)
          : value,
  })
  declare mockup3dReferenceFile: StoredReference | null

  @column({
    prepare: (value: ExtraAssetsDocumentV1 | null) => (value ? JSON.stringify(value) : null),
    consume: (value: string | ExtraAssetsDocumentV1 | null) =>
      value === null || value === undefined
        ? null
        : typeof value === 'string'
          ? (JSON.parse(value) as ExtraAssetsDocumentV1)
          : value,
  })
  declare extraAssets: ExtraAssetsDocumentV1 | null

  @column()
  declare productType: string | null

  @column()
  declare productionMode: string | null

  @column()
  declare pipelineVersion: string | null

  @column()
  declare status: 'processing' | 'completed' | 'approved' | 'failed'

  @column()
  declare artPngPath: string | null

  @column()
  declare mockupJpgPath: string | null

  @column()
  declare matrizPngPath: string | null

  @column()
  declare matrizPdfPath: string | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>
}
