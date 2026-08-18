"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CircleCheck, Loader2, RefreshCw } from "lucide-react";
import { useFeedback } from "@/components/feedback/feedback-provider";
import GenerationSheetThumb from "@/components/studio/generation-sheet-thumb";
import { clearAuthToken, getAuthToken } from "@/lib/auth";
import {
  approveStudioGeneration,
  fetchStudioGenerations,
  type StudioGenerationRow,
} from "@/lib/studio-generations";

function formatWhen(iso?: string): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(d);
  } catch {
    return "—";
  }
}

export default function AprovacoesPage() {
  const router = useRouter();
  const feedback = useFeedback();
  const [items, setItems] = useState<StudioGenerationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [approvingId, setApprovingId] = useState<number | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const firstLoadDoneRef = useRef(false);

  const load = useCallback(async () => {
    const authToken = getAuthToken();
    if (!authToken) {
      router.replace("/login");
      return;
    }
    setToken(authToken);
    setLoading(true);
    const res = await fetchStudioGenerations(authToken);
    if (!res.ok) {
      if (res.unauthorized) {
        clearAuthToken();
        router.replace("/login");
        return;
      }
      feedback.error(res.message);
      setItems([]);
      setLoading(false);
      return;
    }
    setItems(res.items.filter((r) => r.status === "completed"));
    setLoading(false);
  }, [feedback, router]);

  useEffect(() => {
    if (firstLoadDoneRef.current) return;
    firstLoadDoneRef.current = true;
    void load();
  }, [load]);

  async function onApprove(id: number) {
    const authToken = getAuthToken();
    if (!authToken) {
      router.replace("/login");
      return;
    }
    setApprovingId(id);
    const r = await approveStudioGeneration(authToken, id);
    setApprovingId(null);
    if (!r.ok) {
      if (r.unauthorized) {
        clearAuthToken();
        router.replace("/login");
        return;
      }
      feedback.error(r.message);
      return;
    }
    feedback.success("Arte aprovada. Baixe o pacote no histórico ou na criação.");
    void load();
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-400">
            <CircleCheck className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase tracking-widest">Revisão</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-white md:text-3xl">Aprovações pendentes</h1>
          <p className="mt-2 max-w-2xl text-sm text-zinc-400 md:text-base">
            Gerações concluídas aguardando aprovação antes do download do pacote de produção.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:bg-white/10 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <RefreshCw className="h-4 w-4" aria-hidden />
          )}
          Atualizar
        </button>
      </div>

      {loading && items.length === 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-surface-950/50 px-6 py-10 text-sm text-zinc-400">
          <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden />
          Carregando pendências…
        </div>
      ) : null}

      {!loading && items.length === 0 ? (
        <div className="card-surface rounded-2xl p-8 text-center text-sm text-zinc-400">
          Nenhuma arte aguardando aprovação.{" "}
          <Link href="/criacao" className="font-semibold text-accent-400 hover:text-accent-300">
            Gerar nova arte
          </Link>
          {" · "}
          <Link href="/historico" className="font-semibold text-accent-400 hover:text-accent-300">
            Ver histórico
          </Link>
        </div>
      ) : null}

      {items.length > 0 ? (
        <ul className="space-y-3">
          {items.map((row) => {
            const showThumb =
              Boolean(token) && (row.hasPreview || Boolean(row.matrizPngPath));
            return (
              <li
                key={row.id}
                className="card-surface flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:items-center sm:gap-5 sm:p-5"
              >
                {showThumb && token ? (
                  <Link
                    href={`/criacao?id=${row.id}`}
                    className="block shrink-0 overflow-hidden rounded-xl border border-white/10"
                  >
                    <GenerationSheetThumb
                      generationId={row.id}
                      token={token}
                      className="h-28 w-full sm:h-28 sm:w-40"
                      alt={`Prévia #${row.id}`}
                    />
                  </Link>
                ) : (
                  <div className="flex h-28 w-full shrink-0 items-center justify-center rounded-xl border border-dashed border-white/10 bg-zinc-900/50 text-[11px] text-zinc-500 sm:w-40">
                    Sem prévia
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-zinc-500">#{row.id}</span>
                    <span className="text-[11px] text-zinc-500">{formatWhen(row.createdAt)}</span>
                  </div>
                  <p className="text-sm text-zinc-200">
                    Modelo: <span className="text-zinc-300">{row.shirtModel.replace(/_/g, " ")}</span>
                  </p>
                  {row.ownerEmail ? (
                    <p className="text-xs text-zinc-500">
                      Usuário:{" "}
                      <span className="text-zinc-300">
                        {row.ownerName?.trim() || row.ownerEmail}
                      </span>
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Link
                    href={`/criacao?id=${row.id}`}
                    className="rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium text-zinc-300 transition hover:bg-white/5"
                  >
                    Ver prévias
                  </Link>
                  <button
                    type="button"
                    disabled={approvingId === row.id}
                    onClick={() => void onApprove(row.id)}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
                  >
                    {approvingId === row.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    ) : (
                      <Check className="h-4 w-4" aria-hidden />
                    )}
                    Aprovar
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
