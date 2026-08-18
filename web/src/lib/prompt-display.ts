/** Espelha delimitadores em `api/app/lib/prompt_builder.ts`. */
export const VISUAL_PROMPT_DELIMITER = '\n---\n[Prompt visual — motor de imagem]\n'
const LEGACY_VISUAL_PROMPT_DELIMITER = '\n---\n[Enviado ao Ideogram]\n'

export function splitEnrichedPrompt(enriched: string): {
  audit: string
  visualPrompt: string | null
} {
  const idxNew = enriched.indexOf(VISUAL_PROMPT_DELIMITER)
  if (idxNew >= 0) {
    return {
      audit: enriched.slice(0, idxNew).trim(),
      visualPrompt:
        enriched.slice(idxNew + VISUAL_PROMPT_DELIMITER.length).trim() || null,
    }
  }

  const idxLegacy = enriched.indexOf(LEGACY_VISUAL_PROMPT_DELIMITER)
  if (idxLegacy >= 0) {
    return {
      audit: enriched.slice(0, idxLegacy).trim(),
      visualPrompt:
        enriched.slice(idxLegacy + LEGACY_VISUAL_PROMPT_DELIMITER.length).trim() || null,
    }
  }

  return { audit: enriched, visualPrompt: null }
}
