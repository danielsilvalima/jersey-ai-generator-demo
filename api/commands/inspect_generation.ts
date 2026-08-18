import { args, BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import ArtGeneration from '#models/art_generation'

export default class InspectGeneration extends BaseCommand {
  static commandName = 'inspect:generation'
  static description = 'Dump brand_palette / tee mode / palette line for a generation id'

  static options: CommandOptions = {
    startApp: true,
  }

  @args.string({ description: 'Generation id' })
  declare id: string

  async run() {
    const id = Number(this.id)
    const g = await ArtGeneration.find(id)
    if (!g) {
      this.logger.error(`Generation ${id} not found`)
      this.exitCode = 1
      return
    }
    const ep = g.enrichedPrompt ?? ''
    const studioIdx = ep.lastIndexOf('STUDIO BRIEF')
    const out = {
      id: g.id,
      outputMode: g.outputMode,
      brandPalette: g.brandPalette,
      clientBrief: g.clientBrief,
      brandPaletteLine: ep.match(/Brand palette:[^\n]+/)?.[0] ?? null,
      teeReferenceMode: ep.match(/teeReferenceMode=[^\n]+/)?.[0] ?? null,
      modeLine: ep.match(/Mode: [^\n]+/)?.[0] ?? null,
      studioBriefTail: studioIdx >= 0 ? ep.slice(studioIdx, studioIdx + 900) : null,
    }
    this.logger.info(JSON.stringify(out, null, 2))
  }
}
