/**
 * O fluxo de criação foi simplificado para sublimação total + mockup 3D
 * (catalog composite v2). Os campos legados abaixo continuam existindo no
 * estado e no payload (com defaults seguros), mas ficam ocultos na UI:
 * prompt principal, layout da arte, nome do time, descrição do padrão,
 * estilo, paleta da marca (+ menu "Identidade da marca"), versão do
 * composto, tipo de produção, onde aplicar a referência, checkbox
 * "Só molde / composição local" (moldOnly) e brief textual (observações).
 *
 * Em `true`, /criacao oculta prompt/estilo e força catalog_composite_v2 3D.
 * Em `false` (demo), reexibe prompt + estilo e não força o composto 3D.
 */
export const HIDE_LEGACY_COMPOSITE_FIELDS = false;

/** Prompt mínimo enviado quando o campo está oculto na UI. */
export const DEFAULT_HIDDEN_COMPOSITE_PROMPT =
  "Apply design reference on 3D mockup with selected collar; 2D panels pattern-only.";

/** Editor de patrocinador/mascote no mockup 3D. Alinhar com ENABLE_MOCKUP_EXTRA_ASSETS da API. */
export const ENABLE_MOCKUP_EXTRA_ASSETS = false;
