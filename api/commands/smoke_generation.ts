import { args, BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import ArtGeneration from '#models/art_generation'
import User from '#models/user'
import GenerationPipelineService from '#services/generation_pipeline_service'

export default class SmokeGeneration extends BaseCommand {
  static commandName = 'smoke:generation'
  static description = 'Gera uma camiseta esportiva local (moldOnly) para validar o pipeline MVP'

  static options: CommandOptions = {
    startApp: true,
  }

  @args.string({ description: 'E-mail do usuário dono da geração', required: false })
  declare email?: string

  async run() {
    const user = await User.query().orderBy('id', 'asc').first()
    if (!user) {
      this.logger.error('Nenhum usuário no banco. Cadastre-se em /cadastro antes de rodar o smoke test.')
      this.exitCode = 1
      return
    }

    const generation = await ArtGeneration.create({
      userId: user.id,
      prompt:
        'Uniforme sublimacao total: faixa diagonal azul, numero 25 nas costas, estilo esportivo premium',
      style: 'streetwear',
      shirtModel: 'gola_redonda',
      brandPalette: { primaria: '#034694', secundaria: '#FFFFFF', destaque: '#DBA111' },
      clientBrief: { playerNumber: '25', clubName: 'Test FC' },
      elementPositions: { frente: true, costas: true, manga: true, shorts: false },
      moldPanels: {
        painel_frente: true,
        painel_costas: true,
        manga_e: true,
        manga_d: true,
        calcao_f: false,
        calcao_c: false,
      },
      moldOnly: true,
      referenceFiles: null,
      status: 'processing',
    })

    const pipeline = new GenerationPipelineService()
    const result = await pipeline.process(generation, {
      clientBrief: { playerNumber: '25', clubName: 'Test FC' },
      moldPanels: generation.moldPanels ?? undefined,
      moldOnly: true,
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
  }
}
