import { args, BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { buildGenerationPrompts } from '#lib/prompt_builder'
import ArtGeneration from '#models/art_generation'
import User from '#models/user'
import GenerationPipelineService from '#services/generation_pipeline_service'

export default class SmokeImageGeneration extends BaseCommand {
  static commandName = 'smoke:image-generation'
  static description =
    'Gera camiseta esportiva com Gemini (fallback OpenAI) — moldOnly=false'

  static options: CommandOptions = {
    startApp: true,
  }

  @args.string({ description: 'Reservado (compat)', required: false })
  declare provider?: string

  async run() {
    const user = await User.query().orderBy('id', 'asc').first()
    if (!user) {
      this.logger.error('Nenhum usuário no banco.')
      this.exitCode = 1
      return
    }

    const prompt =
      'Uniforme sublimacao total: frente com tipografia bold e faixa diagonal azul, costas com numero 10 grande, mangas com padrao graffiti'
    const palette = { primaria: '#034694', secundaria: '#FFFFFF', destaque: '#DBA111' }
    const clientBrief = { playerNumber: '10', clubName: 'Barcelona FC' }

    const generation = await ArtGeneration.create({
      userId: user.id,
      prompt,
      style: 'premium',
      shirtModel: 'gola_redonda',
      brandPalette: palette,
      clientBrief,
      elementPositions: { frente: true, costas: true, manga: true, shorts: false },
      moldPanels: {
        painel_frente: true,
        painel_costas: true,
        painel_gola: false,
        manga_e: true,
        manga_d: true,
        calcao_f: false,
        calcao_c: false,
      },
      moldOnly: false,
      referenceFiles: null,
      status: 'processing',
    })

    const prompts = buildGenerationPrompts(
      prompt,
      generation.style,
      generation.shirtModel,
      palette,
      clientBrief,
      generation.moldPanels ?? undefined,
      'sublimation_total'
    )

    this.logger.info(`Prompt motor (${prompts.ideogramPrompt.length} chars):`)
    this.logger.info(prompts.ideogramPrompt.slice(0, 220) + '…')

    const pipeline = new GenerationPipelineService()
    try {
      const result = await pipeline.process(generation, {
        clientBrief,
        moldPanels: generation.moldPanels ?? undefined,
        moldOnly: false,
        productionMode: 'sublimation_total',
        elementPositions: generation.elementPositions ?? undefined,
      })

      await generation.refresh()

      this.logger.success(`Geração #${generation.id} concluída (${generation.status})`)
      this.logger.info(`Arte: ${generation.artPngPath}`)
      this.logger.info(`Mockup: ${generation.mockupJpgPath}`)
      this.logger.info(`Matriz: ${generation.matrizPngPath ?? '—'}`)

      if (result.ideogramWarning) {
        this.logger.warning(result.ideogramWarning)
      }
    } catch (err) {
      this.logger.error(err instanceof Error ? err.message : String(err))
      this.exitCode = 1
    }
  }
}
