/**
 * Paleta oficial GAD Sport (PALETA GAD 01.07.25).
 * Convertida do CorelDRAW XML (RGB + CMYK → HEX).
 */

export type GadPaletteColor = {
  /** Nome exibido (ex.: 01-BRANCO) */
  name: string;
  hex: string;
};

function rgb01(r: number, g: number, b: number): string {
  const to = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n * 255)))
      .toString(16)
      .padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`.toUpperCase();
}

function cmyk01(c: number, m: number, y: number, k: number): string {
  const r = (1 - c) * (1 - k);
  const g = (1 - m) * (1 - k);
  const b = (1 - y) * (1 - k);
  return rgb01(r, g, b);
}

/** Cores nomeadas da PALETA GAD — ordem do XML. */
export const GAD_PALETTE_COLORS: readonly GadPaletteColor[] = [
  { name: "01-BRANCO", hex: rgb01(1, 1, 1) },
  { name: "02-PRETO", hex: rgb01(0, 0, 0) },
  { name: "03-CINZA", hex: cmyk01(0.694118, 0.631373, 0.619608, 0.584314) },
  { name: "04-CINZA", hex: cmyk01(0, 0, 0, 0.701961) },
  { name: "05-CINZA", hex: cmyk01(0, 0, 0, 0.5) },
  { name: "06-CINZA", hex: cmyk01(0, 0, 0, 0.2) },
  { name: "07-AZUL", hex: rgb01(0, 0, 1) },
  { name: "08-ROYAL ESCURO", hex: rgb01(0, 0, 0.4) },
  { name: "09-MARINHO CLARO", hex: rgb01(0.12549, 0.172549, 0.403922) },
  { name: "10-MARINHO ESCURO", hex: rgb01(0.113725, 0.172549, 0.270588) },
  { name: "11-CELESTE", hex: rgb01(0, 0.6, 0.882353) },
  { name: "12-CIANO", hex: rgb01(0, 1, 1) },
  { name: "13-AMARELO", hex: cmyk01(0, 0, 1, 0) },
  { name: "14-AMARELO GEMA", hex: rgb01(1, 0.768627, 0.129412) },
  { name: "15-DOURADO", hex: "#B9943C" },
  { name: "16-OURO VELHO", hex: rgb01(0.619608, 0.407843, 0.0117647) },
  { name: "17-VERMELHO", hex: rgb01(0.913725, 0, 0) },
  { name: "18-GRENA", hex: rgb01(0.568627, 0.027451, 0.027451) },
  { name: "19-GRENA JUVENTUS", hex: rgb01(0.4, 0.0392157, 0.168627) },
  { name: "20-ROXO", hex: rgb01(0.580392, 0, 0.709804) },
  { name: "21-ROXO-ESCURO", hex: rgb01(0.321569, 0.109804, 0.6) },
  { name: "22-ROXO2", hex: cmyk01(0.521569, 1, 0, 0.258824) },
  { name: "23-ROXO-3", hex: cmyk01(0.701961, 1, 0.54902, 0.25098) },
  { name: "24-VERDE LIMÃO", hex: rgb01(0, 1, 0.133333) },
  { name: "25-VERDE2", hex: rgb01(0.0156863, 0.909804, 0.145098) },
  { name: "26-VERDE3", hex: cmyk01(1, 0, 0.858824, 0.0313725) },
  { name: "27-VERDE4", hex: rgb01(0, 0.403922, 0.258824) },
  { name: "28-VERDE5", hex: rgb01(0, 0.690196, 0.0901961) },
  { name: "29-VERDE-ESCURO", hex: rgb01(0.117647, 0.364706, 0.227451) },
  { name: "30-ROSA-CHOQUE", hex: rgb01(0.996078, 0, 0.356863) },
  { name: "31-ROSA2", hex: rgb01(0.8, 0.2, 0.4) },
  { name: "32-ROSA3", hex: rgb01(1, 0.247059, 0.552941) },
  { name: "33-ROSA-CLARO", hex: cmyk01(0, 0.403922, 0.0117647, 0) },
  { name: "34-LARANJA", hex: rgb01(1, 0.466667, 0) },
  { name: "35", hex: cmyk01(0.34902, 0.0901961, 0, 0) },
  { name: "36", hex: cmyk01(0.411765, 0.0196078, 0, 0) },
  { name: "37", hex: cmyk01(0.509804, 0, 0.0901961, 0) },
  { name: "38", hex: cmyk01(0.54902, 0.188235, 0, 0) },
  { name: "39", hex: cmyk01(0.690196, 0.0705882, 0, 0) },
  { name: "40-Marrom-escuro", hex: cmyk01(0, 0.2, 0.2, 0.6) },
  { name: "41-Marrom-escuro", hex: rgb01(0.4, 0.2, 0.2) },
  { name: "42-MARROM", hex: rgb01(0.34902, 0.196078, 0.0745098) },
  { name: "43-MARROM3", hex: rgb01(0.541176, 0.254902, 0.0901961) },
  { name: "44-BEGE", hex: rgb01(0.85098, 0.74902, 0.466667) },
  { name: "45", hex: rgb01(0.890196, 0.686275, 0.435294) },
  { name: "R116 G190 B225", hex: rgb01(0.454902, 0.745098, 0.882353) },
  { name: "R15 G15 B15", hex: rgb01(0.0588235, 0.0588235, 0.0588235) },
  { name: "CORAL", hex: rgb01(0.94902, 0.333333, 0.333333) },
] as const;

/** Hex únicos para swatches (compat). */
export const BRAND_SWATCH_COLORS = GAD_PALETTE_COLORS.map((c) => c.hex);
