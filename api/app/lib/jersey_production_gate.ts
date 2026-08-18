import { needsBackTypographyOverlay } from '#lib/jersey_panel_decorator'
import type { ClientBrief } from '#lib/prompt_builder'
import { isAiOnlyJerseyArt } from '#lib/jersey_pipeline_mode'
import { isBowlbyNumberFontReady } from '#lib/ttf_text_renderer'

/**
 * Validates prerequisites for football-jersey back typography before marking a generation complete.
 * Returns an error message when production cannot meet PROJECT.md rules; null when OK.
 */
export function validateJerseyProductionReadiness(
  prompt: string,
  brief?: ClientBrief
): string | null {
  // [LOCAL-OFF] Em modo IA-only a tipografia é desenhada pelo motor de imagem, não por TTF local.
  if (isAiOnlyJerseyArt()) {
    return null
  }

  if (!needsBackTypographyOverlay(prompt, brief)) {
    return null
  }

  if (!isBowlbyNumberFontReady()) {
    return (
      'Fonte BowlbyOneSC-Regular.ttf não encontrada em api/assets/fonts/. ' +
      'Execute npm run setup:fonts e gere novamente para numeração de camisa de futebol.'
    )
  }

  return null
}
