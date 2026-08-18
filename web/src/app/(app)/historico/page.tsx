"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, History, Loader2, RefreshCw } from "lucide-react";
import { useFeedback } from "@/components/feedback/feedback-provider";
import GenerationSheetThumb from "@/components/studio/generation-sheet-thumb";
import { clearAuthToken, getAuthToken } from "@/lib/auth";
import {
  approveStudioGeneration,
  downloadStudioGenerationZip,
  fetchStudioGenerations,
  regenerateStudioGeneration,
  type StudioGenerationRow,
} from "@/lib/studio-generations";

type StatusFilter = "all" | "completed" | "approved" | "failed";

function statusLabel(status: string): string {
  switch (status) {
    case "processing":
      return "Em processamento";
    case "completed":
      return "Concluída — aguardando aprovação";
    case "approved":
      return "Aprovada";
    case "failed":
      return "Falhou";
    default:
      return status;
  }
}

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

const FILTERS: { id: StatusFilter; label: string }[] = [
  { id: "all", label: "Todas" },
  { id: "completed", label: "Só geradas" },
  { id: "approved", label: "Aprovadas" },
  { id: "failed", label: "Falhas" },
];

export default function HistoricoPage() {
  const router = useRouter();
  const feedback = useFeedback();
  const [items, setItems] = useState<StudioGenerationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [approvingId, setApprovingId] = useState<number | null>(null);
  const [regeneratingId, setRegeneratingId] = useState<number | null>(null);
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
    setItems(res.items);
    setLoading(false);
  }, [feedback, router]);

  useEffect(() => {
    if (firstLoadDoneRef.current) return;
    firstLoadDoneRef.current = true;
    void load();
  }, [load]);

  const visible = useMemo(() => {
    if (filter === "all") return items;
    return items.filter((row) => row.status === filter);
  }, [items, filter]);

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
    feedback.success("Arte aprovada. Você já pode baixar o pacote.");
    void load();
  }

  async function onDownload(id: number) {
    const authToken = getAuthToken();
    if (!authToken) {
      router.replace("/login");
      return;
    }
    setDownloadingId(id);
    const r = await downloadStudioGenerationZip(authToken, id);
    setDownloadingId(null);
    if (!r.ok) {
      if (r.unauthorized) {
        clearAuthToken();
        router.replace("/login");
        return;
      }
      feedback.error(r.message);
      return;
    }
    feedback.success("Download do pacote iniciado. Verifique a pasta de downloads do navegador.");
  }

  async function onRegenerate(id: number, status: string) {
    const authToken = getAuthToken();
    if (!authToken) {
      router.replace("/login");
      return;
    }
    setRegeneratingId(id);
    const r = await regenerateStudioGeneration(authToken, id);
    setRegeneratingId(null);
    if (!r.ok) {
      if (r.unauthorized) {
        clearAuthToken();
        router.replace("/login");
        return;
      }
      feedback.error(r.message);
      return;
    }
    const sameId = r.row.id === id;
    feedback.success(
      status === "failed" && sameId
        ? `Pedido #${id} reenviado no mesmo registro. Abrindo na criação…`
        : "Nova versão gerada. Abrindo na criação…",
    );
    router.push(`/criacao?id=${r.row.id}`);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-accent-400">
            <History className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase tracking-widest">Suas gerações</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-white md:text-3xl">Histórico de artes</h1>
          <p className="mt-2 max-w-2xl text-sm text-zinc-400 md:text-base">
            Prévia rápida das artes geradas e aprovadas. Filtre, aprove e baixe o ZIP sem voltar à
            criação.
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

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wide transition ${
              filter === f.id
                ? "bg-accent-500/20 text-accent-200 ring-1 ring-accent-500/40"
                : "bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-zinc-200"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading && items.length === 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-surface-950/50 px-6 py-10 text-sm text-zinc-400">
          <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden />
          Carregando histórico…
        </div>
      ) : null}

      {!loading && items.length === 0 ? (
        <div className="card-surface rounded-2xl p-8 text-center text-sm text-zinc-400">
          Nenhuma geração ainda.{" "}
          <Link href="/criacao" className="font-semibold text-accent-400 hover:text-accent-300">
            Ir à criação de artes
          </Link>
        </div>
      ) : null}

      {!loading && items.length > 0 && visible.length === 0 ? (
        <div className="card-surface rounded-2xl p-8 text-center text-sm text-zinc-400">
          Nenhuma arte neste filtro.
        </div>
      ) : null}

      {visible.length > 0 ? (
        <ul className="space-y-3">
          {visible.map((row) => {
            const showThumb =
              Boolean(token) &&
              (row.hasPreview || Boolean(row.matrizPngPath)) &&
              (row.status === "completed" || row.status === "approved");

            return (
              <li
                key={row.id}
                className="card-surface flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:items-stretch sm:gap-5 sm:p-5"
              >
                {showThumb && token ? (
                  <Link
                    href={`/criacao?id=${row.id}`}
                    className="block shrink-0 overflow-hidden rounded-xl border border-white/10"
                    title="Abrir na criação"
                  >
                    <GenerationSheetThumb
                      generationId={row.id}
                      token={token}
                      className="h-28 w-full sm:h-32 sm:w-44"
                      alt={`Prévia #${row.id}`}
                    />
                  </Link>
                ) : (
                  <div className="flex h-28 w-full shrink-0 items-center justify-center rounded-xl border border-dashed border-white/10 bg-zinc-900/50 text-[11px] text-zinc-500 sm:h-32 sm:w-44">
                    {row.status === "processing"
                      ? "Gerando…"
                      : row.status === "failed"
                        ? "Falhou"
                        : "Sem prévia"}
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-zinc-500">#{row.id}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                        row.status === "approved"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : row.status === "failed"
                            ? "bg-red-500/15 text-red-300"
                            : row.status === "completed"
                              ? "bg-sky-500/15 text-sky-300"
                              : "bg-zinc-500/15 text-zinc-300"
                      }`}
                    >
                      {statusLabel(row.status)}
                    </span>
                    <span className="text-[11px] text-zinc-500">{formatWhen(row.createdAt)}</span>
                  </div>
                  <p className="text-xs text-zinc-500">
                    Modelo:{" "}
                    <span className="text-zinc-400">{row.shirtModel.replace(/_/g, " ")}</span>
                  </p>
                  {row.ownerEmail ? (
                    <p className="text-xs text-zinc-500">
                      Usuário:{" "}
                      <span className="text-zinc-300">
                        {row.ownerName?.trim() || row.ownerEmail}
                      </span>
                      {row.ownerName?.trim() ? (
                        <span className="text-zinc-500"> · {row.ownerEmail}</span>
                      ) : null}
                    </p>
                  ) : null}
                </div>

                <div className="flex shrink-0 flex-wrap gap-2 sm:max-w-[220px] sm:flex-col sm:items-stretch md:justify-end">
                  {row.status !== "processing" ? (
                    <>
                      <Link
                        href={`/criacao?id=${row.id}`}
                        className="inline-flex items-center justify-center rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:bg-white/10"
                      >
                        Ver na criação
                      </Link>
                      <button
                        type="button"
                        disabled={regeneratingId === row.id}
                        onClick={() => void onRegenerate(row.id, row.status)}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-accent-500/40 bg-accent-500/10 px-4 py-2.5 text-sm font-semibold text-accent-300 transition hover:bg-accent-500/20 disabled:opacity-60"
                      >
                        {regeneratingId === row.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        ) : (
                          <RefreshCw className="h-4 w-4" aria-hidden />
                        )}
                        {row.status === "failed" ? "Tentar novamente" : "Nova versão"}
                      </button>
                    </>
                  ) : null}
                  {row.status === "completed" ? (
                    <button
                      type="button"
                      disabled={approvingId === row.id}
                      onClick={() => void onApprove(row.id)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
                    >
                      {approvingId === row.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      ) : null}
                      Aprovar
                    </button>
                  ) : null}
                  {row.status === "approved" ? (
                    <button
                      type="button"
                      disabled={downloadingId === row.id}
                      onClick={() => void onDownload(row.id)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15 disabled:opacity-60"
                    >
                      {downloadingId === row.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      ) : (
                        <Download className="h-4 w-4" aria-hidden />
                      )}
                      Baixar ZIP
                    </button>
                  ) : row.status === "processing" ? (
                    <span className="self-center text-xs text-zinc-500">Aguarde a geração terminar.</span>
                  ) : row.status === "failed" ? (
                    <span className="self-center text-xs text-zinc-500">Pacote indisponível.</span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      <p className="text-center text-sm text-zinc-500">
        <Link href="/criacao" className="font-medium text-accent-400 hover:text-accent-300">
          ← Voltar à criação de artes
        </Link>
      </p>
    </div>
  );
}
