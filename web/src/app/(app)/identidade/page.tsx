"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Save } from "lucide-react";
import { useFeedback } from "@/components/feedback/feedback-provider";
import ColorSwatchField from "@/components/brand/color-swatch-field";
import {
  loadBrandPalette,
  saveBrandPalette,
  type BrandPaletteV1,
} from "@/lib/brand-storage";

export default function IdentidadePage() {
  const feedback = useFeedback();
  const [palette, setPalette] = useState<BrandPaletteV1>(() => loadBrandPalette());

  function updateColor(key: keyof BrandPaletteV1, hex: string) {
    const next = { ...palette, [key]: hex };
    setPalette(next);
    saveBrandPalette(next);
  }

  function saveAndNotify() {
    saveBrandPalette(palette);
    feedback.success("Paleta salva. As próximas artes usarão estas cores.");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-white md:text-3xl">Identidade da marca</h1>
        <p className="mt-2 text-sm text-zinc-400 md:text-base">
          A paleta é aplicada automaticamente nas gerações da criação de artes, mantendo a cor da sua marca em
          cada estampa.
        </p>
      </div>

      <div className="card-surface rounded-2xl p-8">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">Cores da marca</h2>
        <div className="relative z-10 mt-6 grid gap-6 overflow-visible sm:grid-cols-3">
          {(["primaria", "secundaria", "destaque"] as const).map((key) => (
            <ColorSwatchField
              key={key}
              label={key}
              value={palette[key]}
              allowEmpty={key === "destaque"}
              onChange={(hex) => updateColor(key, hex)}
            />
          ))}
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => saveAndNotify()}
            className="btn-primary gap-2"
          >
            <Save className="h-4 w-4" />
            Salvar paleta
          </button>
        </div>
      </div>

      <p className="text-center text-sm text-zinc-500">
        <Link href="/criacao" className="font-medium text-accent-400 hover:text-accent-300">
          Ir à criação de artes
          <ArrowRight className="ml-1 inline h-4 w-4 align-text-bottom" />
        </Link>
      </p>
    </div>
  );
}
