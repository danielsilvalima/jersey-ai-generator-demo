"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Trash2, Upload } from "lucide-react";
import {
  EXTRA_ASSET_MAX_BYTES,
  EXTRA_ASSET_MAX_FILES,
  FACE_REGIONS,
  MOCKUP_ASSET_FACE_LABELS,
  MOCKUP_ASSET_FACES,
  MOCKUP_ASSET_KIND_LABELS,
  MOCKUP_ASSET_KINDS,
  defaultPlacementForFace,
  isAllowedExtraAssetFile,
  objectContainRect,
  placementBoxOnImage,
  rectToStagePercent,
  type ExtraAssetLayer,
  type MockupAssetFace,
  type MockupAssetKind,
  type NormRect,
} from "@/lib/extra-assets";

type Props = {
  layers: ExtraAssetLayer[];
  onChange: (layers: ExtraAssetLayer[]) => void;
  mockupPreviewUrl: string | null;
  productType: "football_kit" | "normal_shirt";
  disabled?: boolean;
};

type DragState =
  | { mode: "move"; id: string; startX: number; startY: number; origX: number; origY: number }
  | { mode: "resize"; id: string; startX: number; startY: number; origW: number; origH: number }
  | { mode: "rotate"; id: string; cx: number; cy: number };

function newId(): string {
  return `ea-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function stageBoxCss(layer: ExtraAssetLayer, contain: NormRect, stage: NormRect) {
  const pct = rectToStagePercent(placementBoxOnImage(layer), contain, stage);
  return {
    left: pct.x,
    top: pct.y,
    width: pct.w,
    height: pct.h,
  };
}

export default function ExtraAssetMockupEditor({
  layers,
  onChange,
  mockupPreviewUrl,
  productType,
  disabled,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [defaultFace, setDefaultFace] = useState<MockupAssetFace>("front");
  const [stageSize, setStageSize] = useState<NormRect>({ x: 0, y: 0, w: 1, h: 1 });
  const [imageSize, setImageSize] = useState<{ w: number; h: number } | null>(null);
  const dragRef = useRef<DragState | null>(null);

  useLayoutEffect(() => {
    setImageSize(null);
  }, [mockupPreviewUrl]);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const sync = () => {
      const rect = el.getBoundingClientRect();
      setStageSize({ x: 0, y: 0, w: Math.max(1, rect.width), h: Math.max(1, rect.height) });
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const contain = useMemo(() => {
    if (!mockupPreviewUrl || !imageSize) {
      return { x: 0, y: 0, w: stageSize.w, h: stageSize.h };
    }
    return objectContainRect(stageSize.w, stageSize.h, imageSize.w, imageSize.h);
  }, [mockupPreviewUrl, imageSize, stageSize]);

  const sortedLayers = useMemo(
    () => [...layers].sort((a, b) => a.zIndex - b.zIndex),
    [layers],
  );

  function updateLayer(
    id: string,
    patch: Partial<ExtraAssetLayer> | ((layer: ExtraAssetLayer) => ExtraAssetLayer),
  ) {
    onChange(
      layers.map((layer) => {
        if (layer.id !== id) return layer;
        return typeof patch === "function" ? patch(layer) : { ...layer, ...patch };
      }),
    );
  }

  function selectLayer(id: string) {
    setSelectedId(id);
    const layer = layers.find((item) => item.id === id);
    if (layer) setDefaultFace(layer.placement.face);
  }

  function addFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    const next = [...layers];
    let lastId: string | null = null;
    for (const file of incoming) {
      if (next.length >= EXTRA_ASSET_MAX_FILES) break;
      if (!isAllowedExtraAssetFile(file) || file.size > EXTRA_ASSET_MAX_BYTES) continue;
      const id = newId();
      const ext = (file.name.split(".").pop() || "png").toLowerCase();
      next.push({
        id,
        clientUploadKey: `${id}.${ext}`,
        kind: "sponsor",
        file,
        previewUrl: URL.createObjectURL(file),
        placement: defaultPlacementForFace(defaultFace),
        zIndex: next.length,
        opacity: 1,
      });
      lastId = id;
    }
    onChange(next);
    if (lastId) setSelectedId(lastId);
  }

  function removeLayer(id: string) {
    const target = layers.find((layer) => layer.id === id);
    if (target?.previewUrl.startsWith("blob:")) URL.revokeObjectURL(target.previewUrl);
    onChange(layers.filter((layer) => layer.id !== id).map((layer, index) => ({ ...layer, zIndex: index })));
    if (selectedId === id) setSelectedId(null);
  }

  function clientPoint(event: React.PointerEvent) {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: contain.w > 0 ? (event.clientX - rect.left - contain.x) / contain.w : 0,
      y: contain.h > 0 ? (event.clientY - rect.top - contain.y) / contain.h : 0,
    };
  }

  function onPointerMove(event: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag) return;
    const layer = layers.find((item) => item.id === drag.id);
    if (!layer) return;
    const region = FACE_REGIONS[layer.placement.face];
    const pt = clientPoint(event);

    if (drag.mode === "move") {
      const dx = (pt.x - drag.startX) / region.w;
      const dy = (pt.y - drag.startY) / region.h;
      updateLayer(drag.id, (current) => ({
        ...current,
        placement: {
          ...current.placement,
          xRatio: Math.min(0.9, Math.max(0, drag.origX + dx)),
          yRatio: Math.min(0.9, Math.max(0, drag.origY + dy)),
        },
      }));
    } else if (drag.mode === "resize") {
      const dx = (pt.x - drag.startX) / region.w;
      const dy = (pt.y - drag.startY) / region.h;
      updateLayer(drag.id, (current) => ({
        ...current,
        placement: {
          ...current.placement,
          widthRatio: Math.min(0.85, Math.max(0.08, drag.origW + dx)),
          heightRatio: Math.min(0.85, Math.max(0.08, drag.origH + dy)),
        },
      }));
    } else {
      const ang = (Math.atan2(pt.y - drag.cy, pt.x - drag.cx) * 180) / Math.PI;
      updateLayer(drag.id, (current) => ({
        ...current,
        placement: { ...current.placement, rotationDeg: Math.round(ang) },
      }));
    }
  }

  const productLabel = productType === "normal_shirt" ? "camisa normal" : "camisa de futebol";

  return (
    <div className="space-y-4 border-t border-white/10 pt-6">
      <div>
        <h3 className="text-base font-semibold text-white">Patrocinadores e extras no mockup 3D</h3>
        <p className="mt-1 text-sm text-zinc-400">
          Aparecem só no mockup 3D da {productLabel}. Os retângulos 2D de produção não mudam. Escolha a
          face de cada arquivo no rodapé e arraste no mockup.
        </p>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        className="sr-only"
        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        disabled={disabled}
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = "";
        }}
      />

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={disabled || layers.length >= EXTRA_ASSET_MAX_FILES}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-xl border border-dashed border-white/20 bg-surface-950/50 px-4 py-3 text-sm text-zinc-300 transition hover:border-white/35 hover:text-zinc-100 disabled:opacity-50"
        >
          <Upload className="h-4 w-4" aria-hidden />
          Enviar patrocinador / mascote
        </button>
        <label className="flex items-center gap-2 text-xs text-zinc-400">
          Face ao enviar
          <select
            value={defaultFace}
            disabled={disabled}
            onChange={(e) => setDefaultFace(e.target.value as MockupAssetFace)}
            className="rounded-lg border border-white/10 bg-surface-900 px-2 py-1.5 text-xs text-zinc-200"
          >
            {MOCKUP_ASSET_FACES.map((value) => (
              <option key={value} value={value}>
                {MOCKUP_ASSET_FACE_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-xs text-zinc-500">
        PNG, JPG ou WEBP · até 10 MB cada · máx. {EXTRA_ASSET_MAX_FILES} arquivos. Para as duas
        mangas, envie o mesmo arquivo duas vezes e escolha Manga E e Manga D no rodapé.
      </p>

      <div
        ref={stageRef}
        className="relative aspect-[4/3] w-full touch-none overflow-hidden rounded-xl border border-white/10 bg-surface-950"
        onPointerMove={onPointerMove}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) setSelectedId(null);
        }}
      >
        {mockupPreviewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={mockupPreviewUrl}
            alt="Mockup 3D base"
            className="absolute inset-0 h-full w-full object-contain"
            onLoad={(event) => {
              setImageSize({
                w: event.currentTarget.naturalWidth,
                h: event.currentTarget.naturalHeight,
              });
            }}
          />
        ) : (
          <CanonicalJersey />
        )}

        {/* Guias leves das faces — não trocam o mockup */}
        {MOCKUP_ASSET_FACES.map((faceKey) => {
          const region = FACE_REGIONS[faceKey];
          const isActiveFace =
            selectedId != null
              ? layers.find((l) => l.id === selectedId)?.placement.face === faceKey
              : false;
          return (
            <div
              key={faceKey}
              className={`pointer-events-none absolute rounded-md border ${
                isActiveFace ? "border-accent-400/50 bg-accent-500/5" : "border-white/10"
              }`}
              style={{
                left: `${((contain.x + region.x * contain.w) / stageSize.w) * 100}%`,
                top: `${((contain.y + region.y * contain.h) / stageSize.h) * 100}%`,
                width: `${(region.w * contain.w / stageSize.w) * 100}%`,
                height: `${(region.h * contain.h / stageSize.h) * 100}%`,
              }}
            >
              <span className="absolute left-1 top-1 rounded bg-black/50 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-zinc-300">
                {MOCKUP_ASSET_FACE_LABELS[faceKey]}
              </span>
            </div>
          );
        })}

        {sortedLayers.map((layer) => {
          const selected = selectedId === layer.id;
          const box = stageBoxCss(layer, contain, stageSize);
          return (
            <div
              key={layer.id}
              role="button"
              tabIndex={0}
              className={`absolute cursor-move border-2 ${
                selected ? "border-accent-400 shadow-[0_0_0_1px_rgba(249,115,22,0.35)]" : "border-white/50"
              }`}
              style={{
                left: `${box.left}%`,
                top: `${box.top}%`,
                width: `${box.width}%`,
                height: `${box.height}%`,
                opacity: layer.opacity,
                transform: `rotate(${layer.placement.rotationDeg}deg)`,
                zIndex: selected ? 40 : layer.zIndex + 10,
              }}
              onPointerDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
                event.currentTarget.setPointerCapture(event.pointerId);
                selectLayer(layer.id);
                const pt = clientPoint(event);
                dragRef.current = {
                  mode: "move",
                  id: layer.id,
                  startX: pt.x,
                  startY: pt.y,
                  origX: layer.placement.xRatio,
                  origY: layer.placement.yRatio,
                };
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={layer.previewUrl} alt="" className="h-full w-full object-contain" />
              {selected ? (
                <>
                  <span
                    className="absolute -right-1.5 -bottom-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm bg-accent-400"
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      const pt = clientPoint(event);
                      dragRef.current = {
                        mode: "resize",
                        id: layer.id,
                        startX: pt.x,
                        startY: pt.y,
                        origW: layer.placement.widthRatio,
                        origH: layer.placement.heightRatio,
                      };
                    }}
                  />
                  <span
                    className="absolute left-1/2 -top-4 h-3.5 w-3.5 -translate-x-1/2 cursor-grab rounded-full bg-accent-300"
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      const imgBox = placementBoxOnImage(layer);
                      dragRef.current = {
                        mode: "rotate",
                        id: layer.id,
                        cx: imgBox.x + imgBox.w / 2,
                        cy: imgBox.y + imgBox.h / 2,
                      };
                    }}
                  />
                </>
              ) : null}
            </div>
          );
        })}
      </div>

      {layers.length ? (
        <ul className="space-y-2">
          {layers.map((layer) => {
            const selected = selectedId === layer.id;
            return (
              <li
                key={layer.id}
                className={`flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2 transition ${
                  selected
                    ? "border-accent-400/50 bg-accent-500/10"
                    : "border-white/10 bg-surface-950/50 hover:border-white/20"
                }`}
              >
                <button
                  type="button"
                  className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-surface-800"
                  onClick={() => selectLayer(layer.id)}
                  aria-pressed={selected}
                  aria-label={`Selecionar ${layer.file?.name ?? "asset"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={layer.previewUrl} alt="" className="h-full w-full object-contain p-1" />
                </button>
                <div className="min-w-0 flex-1 space-y-2">
                  <button
                    type="button"
                    onClick={() => selectLayer(layer.id)}
                    className="block w-full truncate text-left text-sm font-medium text-zinc-200"
                  >
                    {layer.file?.name ?? layer.clientUploadKey}
                    {layer.file ? (
                      <span className="ml-2 font-normal text-zinc-500">
                        {formatFileSize(layer.file.size)}
                      </span>
                    ) : (
                      <span className="ml-2 font-normal text-zinc-500">Já neste pedido</span>
                    )}
                  </button>
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={layer.kind}
                      onFocus={() => selectLayer(layer.id)}
                      onChange={(e) => {
                        selectLayer(layer.id);
                        updateLayer(layer.id, { kind: e.target.value as MockupAssetKind });
                      }}
                      className="rounded-lg border border-white/10 bg-surface-900 px-2 py-1 text-xs text-zinc-200"
                    >
                      {MOCKUP_ASSET_KINDS.map((kind) => (
                        <option key={kind} value={kind}>
                          {MOCKUP_ASSET_KIND_LABELS[kind]}
                        </option>
                      ))}
                    </select>
                    <select
                      value={layer.placement.face}
                      onFocus={() => selectLayer(layer.id)}
                      onChange={(e) => {
                        const nextFace = e.target.value as MockupAssetFace;
                        selectLayer(layer.id);
                        setDefaultFace(nextFace);
                        updateLayer(layer.id, (current) => ({
                          ...current,
                          placement: defaultPlacementForFace(nextFace),
                        }));
                      }}
                      className="rounded-lg border border-white/10 bg-surface-900 px-2 py-1 text-xs text-zinc-200"
                    >
                      {MOCKUP_ASSET_FACES.map((value) => (
                        <option key={value} value={value}>
                          {MOCKUP_ASSET_FACE_LABELS[value]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeLayer(layer.id)}
                  className="rounded-lg p-2 text-zinc-400 hover:bg-red-500/15 hover:text-red-300"
                  aria-label="Remover asset extra"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-xs text-zinc-500">
          Opcional. Sem extras, a geração continua com uma única chamada ao motor.
        </p>
      )}
    </div>
  );
}

function CanonicalJersey() {
  return (
    <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden>
      <rect width="400" height="300" fill="#1A1A1A" />
      <text x="100" y="28" textAnchor="middle" fill="#9CA3AF" fontSize="12">
        FRENTE
      </text>
      <text x="300" y="28" textAnchor="middle" fill="#9CA3AF" fontSize="12">
        COSTAS
      </text>
      <path
        d="M40 55 L75 42 L100 58 L125 42 L160 55 L185 85 L160 95 L168 250 L32 250 L40 95 L15 85 Z"
        fill="#2A2A2A"
        stroke="#D4AF37"
        strokeWidth="2"
      />
      <path
        d="M240 55 L275 42 L300 58 L325 42 L360 55 L385 85 L360 95 L368 250 L232 250 L240 95 L215 85 Z"
        fill="#2A2A2A"
        stroke="#D4AF37"
        strokeWidth="2"
      />
      <text x="200" y="288" textAnchor="middle" fill="#6B7280" fontSize="11">
        Guia canônica — envie o mockup 3D para posicionar com mais precisão
      </text>
    </svg>
  );
}
