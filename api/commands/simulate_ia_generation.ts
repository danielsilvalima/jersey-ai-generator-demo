import { BaseCommand, args } from '@adonisjs/core/ace'
import ArtGeneration from '#models/art_generation'
import SimulatedIaAssetsService from '#services/simulated_ia_assets_service'

export default class SimulateIaGeneration extends BaseCommand {
  static commandName = 'simulate:ia-generation'
  static description =
    'Simula retorno da IA: cria arte.png/mockup.jpg no storage se faltarem, altera com efeito “simulado”, preenche prompt enriquecido e marca a geração como approved'
  static options = { startApp: true } as const

  @args.string({ description: 'ID da linha em art_generations (padrão: 6)', required: false })
  declare id?: string

  async run() {
    const id = Number.parseInt(this.id ?? '6', 10)
    if (!Number.isFinite(id) || id < 1) {
      this.logger.error('Informe um ID numérico válido.')
      this.exitCode = 1
      return
    }

    const gen = await ArtGeneration.find(id)
    if (!gen) {
      this.logger.error(`Geração ${id} não encontrada no banco.`)
      this.exitCode = 1
      return
    }

    await SimulatedIaAssetsService.rewriteAssetsFromDisk(id)
    SimulatedIaAssetsService.applySimulatedRecord(gen)
    await gen.save()

    this.logger.success(
      `Geração ${id}: arquivos em storage/uploads/generations/${id}/ atualizados e status = approved.`
    )
  }
}
