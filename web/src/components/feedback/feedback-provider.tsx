"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { getApiUserMessage, getNetworkErrorMessage } from "@/lib/api";

export type FeedbackVariant = "success" | "error";

type ToastItem = {
  id: string;
  variant: FeedbackVariant;
  message: string;
};

type FeedbackContextValue = {
  /** Mensagem de sucesso (auto-remove em poucos segundos). */
  success: (message: string) => void;
  /** Mensagem de erro (permanece um pouco mais tempo). */
  error: (message: string) => void;
  /** Erro a partir da resposta HTTP + JSON já lido com `readApiJson`. */
  apiError: (res: Response, body: unknown, options: { parseError: boolean }) => void;
  /** Falha de rede ou exceção antes de resposta HTTP. */
  networkError: (err: unknown) => void;
};

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

const SUCCESS_MS = 5200;
const ERROR_MS = 10000;
const MAX_VISIBLE = 5;

function nextId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const remove = useCallback((id: string) => {
    const t = timers.current.get(id);
    if (t) {
      clearTimeout(t);
      timers.current.delete(id);
    }
    setToasts((prev) => prev.filter((x) => x.id !== id));
  }, []);

  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((t) => clearTimeout(t));
      map.clear();
    };
  }, []);

  const push = useCallback(
    (variant: FeedbackVariant, message: string) => {
      const trimmed = message.trim();
      if (!trimmed) return;
      const id = nextId();
      setToasts((prev) => {
        const next = [...prev, { id, variant, message: trimmed }];
        if (next.length <= MAX_VISIBLE) return next;
        const evicted = next.slice(0, next.length - MAX_VISIBLE);
        for (const e of evicted) {
          const old = timers.current.get(e.id);
          if (old) {
            clearTimeout(old);
            timers.current.delete(e.id);
          }
        }
        return next.slice(-MAX_VISIBLE);
      });
      const ms = variant === "success" ? SUCCESS_MS : ERROR_MS;
      timers.current.set(
        id,
        setTimeout(() => {
          remove(id);
        }, ms),
      );
    },
    [remove],
  );

  const success = useCallback((message: string) => push("success", message), [push]);
  const error = useCallback((message: string) => push("error", message), [push]);

  const apiError = useCallback(
    (res: Response, body: unknown, options: { parseError: boolean }) => {
      push("error", getApiUserMessage(res, body, options));
    },
    [push],
  );

  const networkError = useCallback(
    (err: unknown) => {
      push("error", getNetworkErrorMessage(err));
    },
    [push],
  );

  const value = useMemo(
    () => ({ success, error, apiError, networkError }),
    [success, error, apiError, networkError],
  );

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed top-4 right-4 z-[200] flex max-w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
        aria-live="polite"
        aria-relevant="additions text"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.variant === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex gap-3 rounded-xl border px-4 py-3 text-sm leading-snug shadow-lg backdrop-blur-md ${
              t.variant === "success"
                ? "border-emerald-500/35 bg-emerald-950/90 text-emerald-50"
                : "border-red-500/40 bg-red-950/90 text-red-50"
            }`}
          >
            {t.variant === "success" ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden />
            ) : (
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" aria-hidden />
            )}
            <p className="min-w-0 flex-1 pt-0.5">{t.message}</p>
            <button
              type="button"
              onClick={() => remove(t.id)}
              className={`shrink-0 rounded-lg p-1 transition ${
                t.variant === "success"
                  ? "text-emerald-200/80 hover:bg-white/10 hover:text-white"
                  : "text-red-200/80 hover:bg-white/10 hover:text-white"
              }`}
              aria-label="Fechar mensagem"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    throw new Error("useFeedback deve ser usado dentro de FeedbackProvider.");
  }
  return ctx;
}
