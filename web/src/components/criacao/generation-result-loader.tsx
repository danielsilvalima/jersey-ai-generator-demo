"use client";

import { useEffect, useState } from "react";
import { ImageIcon, Layers, Printer, Sparkles } from "lucide-react";

const STEPS = [
  { icon: Sparkles, label: "Processando brief visual…", detail: "Texturas e formas 2D" },
  { icon: Printer, label: "Gerando painéis frente e costas…", detail: "Arte de fundo" },
  { icon: Layers, label: "Montando matriz de sublimação…", detail: "Frente · Costas · Mangas" },
  { icon: ImageIcon, label: "Aplicando clube, número e escudo…", detail: "Tipografia TrueType" },
] as const;

type Props = {
  clubName?: string;
};

export default function GenerationResultLoader({ clubName }: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const [scanY, setScanY] = useState(0);

  useEffect(() => {
    const stepTimer = setInterval(() => {
      setStepIndex((i) => (i + 1) % STEPS.length);
    }, 2800);
    return () => clearInterval(stepTimer);
  }, []);

  useEffect(() => {
    let frame = 0;
    let raf = 0;
    const tick = () => {
      frame += 1;
      setScanY((frame * 1.2) % 100);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const step = STEPS[stepIndex];
  const Icon = step.icon;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-surface-950 via-surface-900 to-surface-950 p-6 md:p-8">
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-accent-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-amber-500/10 blur-3xl" />

      <div className="relative grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <div className="space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-accent-500/30 bg-accent-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-accent-300">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent-400 opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-accent-400" />
            </span>
            Gerando arte
          </div>

          <div className="space-y-2">
            <h3 className="text-lg font-semibold text-white">Compondo sua matriz 2D</h3>
            <p className="text-sm text-zinc-400">
              {clubName ? (
                <>
                  Uniforme para <span className="font-medium text-zinc-200">{clubName}</span> — texturas
                  pela IA; tipografia e matriz montadas pelo EstampaFlow.
                </>
              ) : (
                "Texturas geradas pela IA; tipografia e matriz montadas pelo EstampaFlow."
              )}
            </p>
          </div>

          <div
            key={stepIndex}
            className="flex items-start gap-3 rounded-xl border border-white/10 bg-black/30 p-4 transition-opacity duration-500"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-600/20 text-accent-300">
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-medium text-zinc-100">{step.label}</p>
              <p className="mt-0.5 text-xs text-zinc-500">{step.detail}</p>
            </div>
          </div>

          <div className="flex gap-1.5">
            {STEPS.map((_, i) => (
              <div
                key={i}
                className={`h-1 flex-1 rounded-full transition-all duration-500 ${
                  i === stepIndex ? "bg-accent-400" : "bg-white/10"
                }`}
              />
            ))}
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-md">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-white/10 bg-[#0a0a0c] p-4 shadow-inner">
            <p className="mb-3 text-center text-sm font-semibold uppercase tracking-[0.25em] text-amber-400/90">
              SUBLIMAÇÃO TOTAL
            </p>

            <div className="grid h-[calc(100%-2rem)] grid-cols-[1.1fr_1.1fr_0.55fr] grid-rows-2 gap-2">
              <PanelSlot label="Frente" active={stepIndex >= 1} className="col-span-1 row-span-2" delay={0} />
              <PanelSlot label="Costas" active={stepIndex >= 1} className="col-span-1 row-span-2" delay={150} />
              <PanelSlot label="Manga E" active={stepIndex >= 2} className="col-span-1 row-span-1" delay={300} small />
              <PanelSlot label="Manga D" active={stepIndex >= 2} className="col-span-1 row-span-1" delay={450} small />
            </div>

            <div
              className="pointer-events-none absolute inset-x-4 h-8 bg-gradient-to-b from-accent-400/0 via-accent-400/25 to-accent-400/0 blur-sm"
              style={{ top: `${scanY}%`, transition: "top 0.05s linear" }}
            />
          </div>

          <p className="mt-3 text-center text-xs text-zinc-500">
            Isso pode levar até 1–2 minutos · motor de imagem + compositor EstampaFlow
          </p>
        </div>
      </div>
    </div>
  );
}

function PanelSlot({
  label,
  active,
  className,
  delay,
  small,
}: {
  label: string;
  active: boolean;
  className?: string;
  delay: number;
  small?: boolean;
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-md border border-white/15 bg-[#034694]/40 ${className ?? ""}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div
        className={`absolute inset-0 bg-gradient-to-br from-white/10 to-transparent ${
          active ? "animate-pulse" : "opacity-30"
        }`}
      />
      {active ? (
        <div
          className="absolute inset-0 bg-[repeating-linear-gradient(-45deg,rgba(219,161,17,0.15)_0,rgba(219,161,17,0.15)_2px,transparent_2px,transparent_10px)]"
          style={{ animation: "panel-fill 1.8s ease-in-out infinite alternate" }}
        />
      ) : null}
      <span
        className={`absolute bottom-1 left-0 right-0 text-center font-mono uppercase tracking-wider text-white/50 ${
          small ? "text-[8px]" : "text-[9px]"
        }`}
      >
        {label}
      </span>
    </div>
  );
}
