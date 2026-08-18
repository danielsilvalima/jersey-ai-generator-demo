import { CLIENT_MOLD_CM } from '#lib/client_mold_layout'
import {
  GAD_BACK_TYPO_HORIZONTAL_INSET_RATIO,
  GAD_FRONT_ART_INSET_RATIO,
  GAD_FRONT_ART_MAX_COVER_RATIO,
  buildNoPanelCaptionTextRule,
} from '#lib/jersey_ai_prompt'

/**
 * Restrições do gabarito GAD Sport (GAD-MATRIZ-GABARITO.pdf).
 * Usado no prompt da IA — o PDF não é enviado como imagem à API.
 */
export function buildGadGabaritoMatrizPrompt(): string {
  const frontInsetPct = Math.round(GAD_FRONT_ART_INSET_RATIO * 100)
  const backInsetPct = Math.round(GAD_BACK_TYPO_HORIZONTAL_INSET_RATIO * 100)

  const { front, back, sleeve } = CLIENT_MOLD_CM

  return [
    'GAD SPORT PRODUCTION GABARITO (matrix template — operator overlays this PNG in CorelDRAW):',
    `Sheet layout MUST match gabarito "GAD-MATRIZ-GABARITO": TOP ROW = front body ${front.w}×${front.h} cm | back body ${back.w}×${back.h} cm | left sleeve strip ${sleeve.w}×${sleeve.h} cm; BOTTOM ROW centered = right sleeve strip ${sleeve.w}×${sleeve.h} cm (positional layout only — do NOT write panel names inside the image).`,
    buildNoPanelCaptionTextRule(),
    'CRITICAL — STAY INSIDE GABARITO: reference artwork, team name, player number, player name and sleeve graphics must remain FULLY INSIDE their panel rectangles AND inside printable safe zones.',
    'Nothing may cross panel borders or sit in armhole cutout zones (upper side corners of torso panels are trimmed when placed on the physical mold).',
    'No graphics may bleed from sleeve panels into back or front panels — each panel is strictly isolated.',
    `FRONT safe zone: minimum ${frontInsetPct}% primary-color margin on all four sides (~${(front.w * GAD_FRONT_ART_INSET_RATIO).toFixed(1)} cm horizontal, ~${(front.h * GAD_FRONT_ART_INSET_RATIO).toFixed(1)} cm vertical on ${front.w}×${front.h} cm). Art max ~${Math.round(GAD_FRONT_ART_MAX_COVER_RATIO * 100)}% of panel size — keep reference SMALL.`,
    `BACK typography vertical stack (time → number → player): place entire block LOWER on panel — team ~28%, number ~56%, player ~86% from top (shift down for GAD mold armhole cutouts).`,
    `BACK typography safe zone: center column ~${100 - backInsetPct * 2}% width (~${backInsetPct}% margin each side); vertical stack time → number → player with football-kit spacing — all in secondary ink on primary background.`,
    'SLEEVES: graphics fully inside each 53×24 cm rectangle — native horizontal design, not stretched front art.',
    'Output is a flat 4-panel print sheet for gabarito alignment — NOT a shirt silhouette, NOT a mockup photo, NOT a mannequin, NOT a 3D garment render.',
  ].join(' ')
}

export const GAD_GABARITO_PDF_REL_PATH = 'assets/gabarito/GAD-MATRIZ-GABARITO.pdf'
