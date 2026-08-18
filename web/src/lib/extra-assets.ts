export const MOCKUP_ASSET_KINDS = ["sponsor", "mascot", "crest", "patch", "custom"] as const;
export type MockupAssetKind = (typeof MOCKUP_ASSET_KINDS)[number];

export const MOCKUP_ASSET_FACES = ["front", "back", "sleeve_l", "sleeve_r"] as const;
export type MockupAssetFace = (typeof MOCKUP_ASSET_FACES)[number];

export const MOCKUP_ASSET_KIND_LABELS: Record<MockupAssetKind, string> = {
  sponsor: "Patrocinador",
  mascot: "Mascote",
  crest: "Escudo",
  patch: "Patch",
  custom: "Outro",
};

export const MOCKUP_ASSET_FACE_LABELS: Record<MockupAssetFace, string> = {
  front: "Frente",
  back: "Costas",
  sleeve_l: "Manga E",
  sleeve_r: "Manga D",
};

export type ExtraAssetLayer = {
  id: string;
  clientUploadKey: string;
  kind: MockupAssetKind;
  file: File | null;
  previewUrl: string;
  placement: {
    face: MockupAssetFace;
    xRatio: number;
    yRatio: number;
    widthRatio: number;
    heightRatio: number;
    rotationDeg: number;
  };
  zIndex: number;
  opacity: number;
  instruction?: string;
};

export const EXTRA_ASSET_MAX_FILES = 8;
export const EXTRA_ASSET_MAX_BYTES = 10 * 1024 * 1024;

export function toExtraAssetsClientDocument(layers: ExtraAssetLayer[]) {
  if (!layers.length) return null;
  return {
    schemaVersion: 1 as const,
    editorVersion: "mockup-assets-v1" as const,
    coordinateSpace: { width: 1000, height: 1000 },
    assets: layers.map((layer) => ({
      id: layer.id,
      clientUploadKey: layer.clientUploadKey,
      kind: layer.kind,
      placement: layer.placement,
      zIndex: layer.zIndex,
      opacity: layer.opacity,
      instruction: layer.instruction,
    })),
  };
}

export function isAllowedExtraAssetFile(file: File): boolean {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  return ["png", "jpg", "jpeg", "webp"].includes(ext);
}

export function isMockupAssetKind(value: unknown): value is MockupAssetKind {
  return typeof value === "string" && (MOCKUP_ASSET_KINDS as readonly string[]).includes(value);
}

export function isMockupAssetFace(value: unknown): value is MockupAssetFace {
  return typeof value === "string" && (MOCKUP_ASSET_FACES as readonly string[]).includes(value);
}

/**
 * Regiões do mockup 3D — espelho de api/app/lib/extra_assets/face_regions.ts
 */
export const FACE_REGIONS: Record<MockupAssetFace, { x: number; y: number; w: number; h: number }> = {
  front: { x: 0.02, y: 0.1, w: 0.46, h: 0.82 },
  back: { x: 0.52, y: 0.1, w: 0.46, h: 0.82 },
  sleeve_l: { x: 0.005, y: 0.28, w: 0.08, h: 0.34 },
  sleeve_r: { x: 0.415, y: 0.28, w: 0.08, h: 0.34 },
};

export function defaultPlacementForFace(face: MockupAssetFace): ExtraAssetLayer["placement"] {
  if (face === "sleeve_l" || face === "sleeve_r") {
    return {
      face,
      xRatio: 0.18,
      yRatio: 0.22,
      widthRatio: 0.58,
      heightRatio: 0.34,
      rotationDeg: 0,
    };
  }
  return {
    face,
    xRatio: 0.25,
    yRatio: 0.35,
    widthRatio: 0.35,
    heightRatio: 0.28,
    rotationDeg: 0,
  };
}

function readRatio(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
}

export type StoredPlacementInput = {
  face?: string;
  xRatio?: number;
  yRatio?: number;
  widthRatio?: number;
  heightRatio?: number;
  rotationDeg?: number;
};

/**
 * Pedidos antigos gravaram x/y/tamanho relativos à caixa de manga no peito.
 * Reabrir com as regiões novas deixava o logo no canto, pequeno demais para o pin.
 */
export function placementFromStored(
  face: MockupAssetFace,
  raw: StoredPlacementInput | undefined,
): ExtraAssetLayer["placement"] {
  const fallback = defaultPlacementForFace(face);
  const placement: ExtraAssetLayer["placement"] = {
    face,
    xRatio: readRatio(raw?.xRatio, fallback.xRatio),
    yRatio: readRatio(raw?.yRatio, fallback.yRatio),
    widthRatio: readRatio(raw?.widthRatio, fallback.widthRatio),
    heightRatio: readRatio(raw?.heightRatio, fallback.heightRatio),
    rotationDeg: Math.min(180, Math.max(-180, readRatio(raw?.rotationDeg, 0))),
  };
  if (
    (face === "sleeve_l" || face === "sleeve_r") &&
    (placement.widthRatio < 0.42 || placement.heightRatio < 0.24)
  ) {
    return { ...fallback, rotationDeg: placement.rotationDeg };
  }
  return placement;
}

export type NormRect = { x: number; y: number; w: number; h: number };

/** Caixa da imagem com object-contain dentro do palco (letterbox). */
export function objectContainRect(
  containerW: number,
  containerH: number,
  imageW: number,
  imageH: number,
): NormRect {
  if (containerW <= 0 || containerH <= 0 || imageW <= 0 || imageH <= 0) {
    return { x: 0, y: 0, w: Math.max(containerW, 1), h: Math.max(containerH, 1) };
  }
  const scale = Math.min(containerW / imageW, containerH / imageH);
  const w = imageW * scale;
  const h = imageH * scale;
  return {
    x: (containerW - w) / 2,
    y: (containerH - h) / 2,
    w,
    h,
  };
}

export function placementBoxOnImage(layer: ExtraAssetLayer): NormRect {
  const region = FACE_REGIONS[layer.placement.face];
  return {
    x: region.x + layer.placement.xRatio * region.w,
    y: region.y + layer.placement.yRatio * region.h,
    w: layer.placement.widthRatio * region.w,
    h: layer.placement.heightRatio * region.h,
  };
}

export function rectToStagePercent(box: NormRect, contain: NormRect, stage: NormRect): NormRect {
  return {
    x: ((contain.x + box.x * contain.w) / stage.w) * 100,
    y: ((contain.y + box.y * contain.h) / stage.h) * 100,
    w: (box.w * contain.w / stage.w) * 100,
    h: (box.h * contain.h / stage.h) * 100,
  };
}
