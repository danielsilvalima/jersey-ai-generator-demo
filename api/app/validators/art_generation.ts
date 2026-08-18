import vine from '@vinejs/vine'

const hexColor = vine.string().regex(/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/)

const optionalDestaqueColor = vine
  .string()
  .trim()
  .regex(/^$|^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/i)
  .optional()

const clientBriefSchema = vine.object({
  clubName: vine.string().trim().maxLength(120).optional(),
  teamCategory: vine.string().trim().maxLength(120).optional(),
  modality: vine.string().trim().maxLength(80).optional(),
  playerNumber: vine.string().trim().maxLength(8).optional(),
  playerName: vine.string().trim().maxLength(40).optional(),
  graduationYear: vine.string().trim().regex(/^20\d{2}$/).optional(),
  productionNotes: vine.string().trim().maxLength(2000).optional(),
  /** Só camisa normal — ver teeReferenceMode no payload raiz também. */
  teeReferenceMode: vine.enum(['replace_logos', 'mockup_ready'] as const).optional(),
  colorMode: vine.enum(['keep_reference', 'apply_palette'] as const).optional(),
})

const moldPanelsSchema = vine.object({
  painel_frente: vine.boolean().optional(),
  painel_costas: vine.boolean().optional(),
  painel_gola: vine.boolean().optional(),
  manga_e: vine.boolean().optional(),
  manga_d: vine.boolean().optional(),
  calcao_f: vine.boolean().optional(),
  calcao_c: vine.boolean().optional(),
})

const elementPositionsSchema = vine.object({
  frente: vine.boolean().optional(),
  costas: vine.boolean().optional(),
  manga: vine.boolean().optional(),
  shorts: vine.boolean().optional(),
})

export const createArtGenerationSchema = vine.object({
  /**
   * UI composta pode omitir o prompt (campo oculto). Aceita vazio;
   * o controller preenche um default no modo catalog_composite_*.
   */
  prompt: vine.string().trim().maxLength(4000).optional(),
  style: vine.enum([
    'cristao',
    'streetwear',
    'anime',
    'infantil',
    'minimalista',
    'premium',
    'oversized',
  ] as const),
  /** Tipo de gola (3D). Valores legados (gola_redonda, oversized, …) ainda aceitos. */
  shirtModel: vine.enum([
    'gola_classica',
    'gola_v',
    'gola_padre',
    'gola_polo',
    'gola_italiana',
    'gola_canoa',
    'gola_redonda',
    'oversized',
    'babylook',
    'long_manga',
  ] as const),
  brandPalette: vine.object({
    primaria: hexColor,
    secundaria: hexColor,
    destaque: optionalDestaqueColor,
  }),
  clientBrief: clientBriefSchema.optional(),
  moldPanels: moldPanelsSchema.optional(),
  elementPositions: elementPositionsSchema.optional(),
  /** sublimacao_total = matriz 4+ painéis; chest_print = estampa peito (arte + mockup). */
  productionMode: vine.enum(['sublimation_total', 'chest_print'] as const).optional(),
  /** Se true, pula motor de IA (colagem local da referência ou molde programático). */
  moldOnly: vine.boolean().optional(),
  /** crest_centered (padrão) | all_over_pattern (padrão dinâmico frente↔mangas). */
  artLayout: vine.enum(['crest_centered', 'all_over_pattern'] as const).optional(),
  /** Descrição textual do padrão/fundo (cores, faixas, ângulo) — vai no prompt visual. */
  patternBrief: vine.string().trim().maxLength(2000).optional(),
  /** Nome do time: frente (diafragma, grande) | costas (acima do número) | ambos. */
  teamNamePlacement: vine.enum(['front', 'back', 'both'] as const).optional(),
  /**
   * football_kit (padrão) = fluxo soccer intacto.
   * normal_shirt = fluxo paralelo t-shirt (catalog_composite_tee_v2).
   */
  productType: vine.enum(['football_kit', 'normal_shirt'] as const).optional(),
  /**
   * keep_reference (padrão) = manter cores da referência/mockup (não injeta paleta no prompt).
   * apply_palette = troca cores do tecido conforme brandPalette.
   */
  colorMode: vine.enum(['keep_reference', 'apply_palette'] as const).optional(),
  /**
   * Só camisa normal (tee):
   * replace_logos (padrão) = descartar logos do mockup e aplicar logo da referência.
   * mockup_ready = mockup já correto; só fundo + logo da estamparia.
   */
  teeReferenceMode: vine.enum(['replace_logos', 'mockup_ready'] as const).optional(),
  /**
   * catalog_composite_v1 = 1 imagem (mockup 3D + gabarito 2D).
   * catalog_composite_v2 = 1 imagem (≈30% mockup 3D | ≈70% retângulos FRONT|BACK + mangas embaixo) — futebol.
   * catalog_composite_tee_v2 = mesmo layout, camisa normal (sem bermuda/meia).
   * legacy / omitido = fluxo matriz 2D atual.
   */
  outputMode: vine
    .enum([
      'catalog_composite_v1',
      'catalog_composite_v2',
      'catalog_composite_tee_v2',
      'catalog_composite_v3',
      'catalog_composite_tee_v3',
      'legacy',
    ] as const)
    .optional(),
})

export const createArtGenerationValidator = vine.compile(createArtGenerationSchema)

export type CreateArtGenerationPayload = Awaited<
  ReturnType<typeof createArtGenerationValidator.validate>
>
