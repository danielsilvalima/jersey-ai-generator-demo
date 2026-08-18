"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

const sheetThumbCache = new Map<number, string>();

type Props = {
  generationId: number;
  token: string;
  alt?: string;
  className?: string;
};

/**
 * Lightweight sheet JPEG for histórico list cards.
 */
export default function GenerationSheetThumb({
  generationId,
  token,
  alt = "Prévia da geração",
  className = "",
}: Props) {
  const [url, setUrl] = useState<string | null>(() => sheetThumbCache.get(generationId) ?? null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const cached = sheetThumbCache.get(generationId);
    if (cached) {
      setUrl(cached);
      setFailed(false);
      return;
    }

    setUrl(null);
    setFailed(false);

    void (async () => {
      const res = await apiFetch(`/api/v1/studio/generations/${generationId}/preview/thumb`, {
        token,
      });
      if (!res.ok || cancelled) {
        if (!cancelled) setFailed(true);
        return;
      }
      const contentType = res.headers.get("content-type") ?? "";
      if (!contentType.startsWith("image/")) {
        if (!cancelled) setFailed(true);
        return;
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      sheetThumbCache.set(generationId, objectUrl);
      if (!cancelled) setUrl(objectUrl);
    })();

    return () => {
      cancelled = true;
    };
  }, [generationId, token]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-zinc-900 text-[10px] text-zinc-500 ${className}`}
      >
        Sem prévia
      </div>
    );
  }

  if (!url) {
    return (
      <div className={`animate-pulse bg-zinc-800/80 ${className}`} aria-hidden />
    );
  }

  return (
    <div className={`relative overflow-hidden bg-zinc-950 ${className}`}>
      <Image src={url} alt={alt} fill unoptimized className="object-cover" sizes="160px" />
    </div>
  );
}
