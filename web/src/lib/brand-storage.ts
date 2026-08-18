const STORAGE_KEY = "estampaflow.brandPalette.v1";

export type BrandPaletteV1 = {
  primaria: string;
  secundaria: string;
  destaque: string;
};

const defaultPalette: BrandPaletteV1 = {
  primaria: "#FF6B00",
  secundaria: "#1A1A1A",
  destaque: "#FFD700",
};

export function loadBrandPalette(): BrandPaletteV1 {
  if (typeof window === "undefined") return defaultPalette;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultPalette;
    const parsed = JSON.parse(raw) as Partial<BrandPaletteV1>;
    return {
      primaria: typeof parsed.primaria === "string" ? parsed.primaria : defaultPalette.primaria,
      secundaria:
        typeof parsed.secundaria === "string" ? parsed.secundaria : defaultPalette.secundaria,
      destaque: typeof parsed.destaque === "string" ? parsed.destaque : defaultPalette.destaque,
    };
  } catch {
    return defaultPalette;
  }
}

export function saveBrandPalette(palette: BrandPaletteV1): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(palette));
}
