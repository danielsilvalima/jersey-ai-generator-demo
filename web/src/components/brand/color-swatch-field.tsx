"use client";

import { useEffect, useId, useRef, useState } from "react";
import { GAD_PALETTE_COLORS } from "@/lib/gad-palette";

/** @deprecated use GAD_PALETTE_COLORS — mantido para imports antigos */
export { BRAND_SWATCH_COLORS } from "@/lib/gad-palette";

function normalizeHex(raw: string): string | null {
  const t = raw.trim();
  if (/^#[0-9A-Fa-f]{6}$/i.test(t)) return t.toUpperCase();
  if (/^[0-9A-Fa-f]{6}$/i.test(t)) return `#${t.toUpperCase()}`;
  if (/^#[0-9A-Fa-f]{3}$/i.test(t)) {
    const h = t.slice(1);
    return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toUpperCase();
  }
  return null;
}

type Props = {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  /** Optional denser layout for criação grid */
  compact?: boolean;
  /** When true, empty input clears the color (e.g. destaque opcional). */
  allowEmpty?: boolean;
};

/**
 * Brand color field: click opens GAD palette swatch panel.
 * Hover previews name + hex; commit only on click (or typed blur).
 */
export default function ColorSwatchField({
  label,
  value,
  onChange,
  compact = false,
  allowEmpty = false,
}: Props) {
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [hoverPreview, setHoverPreview] = useState<string | null>(null);
  const [hoverName, setHoverName] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setDraft(value);
      setHoverPreview(null);
      setHoverName(null);
    }
  }, [value, open]);

  useEffect(() => {
    if (!open) return;
    function onDocPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setHoverPreview(null);
        setHoverName(null);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        setHoverPreview(null);
        setHoverName(null);
      }
    }
    document.addEventListener("pointerdown", onDocPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDocPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const display = hoverPreview ?? draft;
  const chipHex = normalizeHex(value);

  function commitTyped() {
    const trimmed = draft.trim();
    if (!trimmed) {
      if (allowEmpty) {
        setDraft("");
        if (value !== "") onChange("");
      } else {
        setDraft(value);
      }
      return;
    }
    const next = normalizeHex(trimmed);
    if (!next) {
      setDraft(value);
      return;
    }
    setDraft(next);
    if (next !== value) onChange(next);
  }

  function pickSwatch(hex: string) {
    const next = hex.toUpperCase();
    setDraft(next);
    setHoverPreview(null);
    setHoverName(null);
    onChange(next);
    setOpen(false);
  }

  return (
    <div ref={rootRef} className="relative block space-y-2">
      <span
        className={`font-medium capitalize text-zinc-400 ${compact ? "text-xs" : "text-sm text-zinc-300"}`}
      >
        {label}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          aria-label={`Abrir paleta GAD — ${label}`}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => {
            setOpen((v) => !v);
            setHoverPreview(null);
            setHoverName(null);
            setDraft(value);
          }}
          className={`h-11 w-14 shrink-0 rounded-lg border shadow-inner transition hover:border-accent-500/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/50 ${
            chipHex ? "border-white/15" : "border-dashed border-white/25 bg-zinc-800/60"
          }`}
          style={chipHex ? { backgroundColor: chipHex } : undefined}
        />
        <input
          type="text"
          value={display}
          spellCheck={false}
          onFocus={() => {
            setOpen(true);
            setHoverPreview(null);
            setHoverName(null);
            setDraft(value);
          }}
          onChange={(e) => {
            setHoverPreview(null);
            setHoverName(null);
            setDraft(e.target.value);
          }}
          onBlur={() => {
            window.setTimeout(() => {
              if (!rootRef.current?.contains(document.activeElement)) {
                commitTyped();
              }
            }, 120);
          }}
          className={`input-dark flex-1 font-mono ${compact ? "text-xs" : "text-sm"} ${
            hoverPreview ? "text-accent-300" : ""
          }`}
          placeholder="#"
        />
      </div>

      {open ? (
        <div
          id={panelId}
          role="listbox"
          aria-label={`Paleta GAD — ${label}`}
          className="absolute left-0 right-0 z-40 mt-1 max-h-72 overflow-y-auto rounded-xl border border-white/15 bg-surface-900/98 p-3 shadow-xl backdrop-blur"
        >
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Paleta GAD
          </p>
          <p className="mb-2 truncate text-[10px] text-zinc-400">
            {hoverName && hoverPreview
              ? `${hoverName} · ${hoverPreview}`
              : "Passe o mouse para ver o nome · clique para aplicar"}
          </p>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
            {GAD_PALETTE_COLORS.map((swatch) => {
              const selected = chipHex?.toUpperCase() === swatch.hex.toUpperCase();
              return (
                <button
                  key={`${swatch.name}-${swatch.hex}`}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  aria-label={swatch.name}
                  title={`${swatch.name} (${swatch.hex})`}
                  onMouseEnter={() => {
                    setHoverPreview(swatch.hex);
                    setHoverName(swatch.name);
                  }}
                  onMouseLeave={() => {
                    setHoverPreview(null);
                    setHoverName(null);
                  }}
                  onFocus={() => {
                    setHoverPreview(swatch.hex);
                    setHoverName(swatch.name);
                  }}
                  onBlur={() => {
                    setHoverPreview(null);
                    setHoverName(null);
                  }}
                  onClick={() => pickSwatch(swatch.hex)}
                  className={`aspect-square rounded-md border transition ${
                    selected
                      ? "border-accent-400 ring-2 ring-accent-500/60"
                      : "border-white/10 hover:scale-105 hover:border-white/40"
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                />
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
