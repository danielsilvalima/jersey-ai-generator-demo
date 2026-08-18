"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

const PANELS = [
  { key: "painel_frente", label: "Frente", size: "60 × 78 cm", aspect: "aspect-[60/78]" },
  { key: "painel_costas", label: "Costas", size: "60 × 78 cm", aspect: "aspect-[60/78]" },
  { key: "manga_e", label: "Manga E", size: "53 × 24 cm", aspect: "aspect-[53/24]" },
  { key: "manga_d", label: "Manga D", size: "53 × 24 cm", aspect: "aspect-[53/24]" },
] as const;

type Props = {
  generationId: number;
  token: string;
};

/** In-memory blob URLs so approve/download does not refetch. */
const panelThumbCache = new Map<string, string>();

function cacheKey(generationId: number, panelKey: string) {
  return `${generationId}:${panelKey}`;
}

export default function FourPanelPreview({ generationId, token }: Props) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setLoading(true);
      const next: Record<string, string> = {};

      await Promise.all(
        PANELS.map(async (panel) => {
          const key = cacheKey(generationId, panel.key);
          const cached = panelThumbCache.get(key);
          if (cached) {
            next[panel.key] = cached;
            return;
          }

          const res = await apiFetch(
            `/api/v1/studio/generations/${generationId}/preview/panel/${panel.key}?variant=thumb`,
            { token },
          );
          if (!res.ok || cancelled) return;
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          panelThumbCache.set(key, url);
          next[panel.key] = url;
        }),
      );

      if (!cancelled) {
        setUrls(next);
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [generationId, token]);

  if (loading) {
    return <p className="text-xs text-zinc-500">Carregando prévias…</p>;
  }

  const loadedCount = PANELS.filter((p) => urls[p.key]).length;
  if (loadedCount === 0) {
    return null;
  }

  return (
    <div className="space-y-2 sm:col-span-2">
      <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
        4 painéis (prévia)
      </p>
      <div className="grid grid-cols-2 gap-3">
        {PANELS.map((panel) => {
          const src = urls[panel.key];
          return (
            <div
              key={panel.key}
              className="overflow-hidden rounded-xl border border-white/10 bg-black"
            >
              <div className="border-b border-white/10 px-2 py-1.5 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-300">
                  {panel.label}
                </p>
                <p className="text-[9px] text-zinc-500">{panel.size}</p>
              </div>
              <div className={`relative w-full overflow-hidden ${panel.aspect}`}>
                {src ? (
                  <Image
                    src={src}
                    alt={panel.label}
                    fill
                    unoptimized
                    className="object-contain"
                  />
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center text-[10px] text-zinc-500">
                    Indisponível
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
