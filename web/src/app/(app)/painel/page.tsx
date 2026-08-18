"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CircleCheck, History, Loader2, Sparkles } from "lucide-react";
import { useFeedback } from "@/components/feedback/feedback-provider";
import { clearAuthToken, getAuthToken } from "@/lib/auth";
import { fetchStudioGenerations, type StudioGenerationRow } from "@/lib/studio-generations";

function countByStatus(items: StudioGenerationRow[], status: string) {
  return items.filter((i) => i.status === status).length;
}

function statusLabel(status: string): string {
  switch (status) {
    case "processing":
      return "Em processamento";
    case "completed":
      return "Aguardando aprovação";
    case "approved":
      return "Aprovada";
    case "failed":
      return "Falhou";
    default:
      return status;
  }
}

function formatShirtModel(shirtModel: string): string {
  if (!shirtModel || shirtModel === "-") return "Modelo não informado";
  return shirtModel.replace(/_/g, " ");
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

export default function PainelPage() {
  const router = useRouter();
  const feedback = useFeedback();
  const [items, setItems] = useState<StudioGenerationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const firstLoadDoneRef = useRef(false);

  const load = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      router.replace("/login");
      return;
    }
    setLoading(true);
    const res = await fetchStudioGenerations(token);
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

  const stats = useMemo(() => {
    const now = new Date();
    const thisMonth = items.filter((row) => {
      if (!row.createdAt) return false;
      const d = new Date(row.createdAt);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).length;
    return {
      thisMonth,
      pending: countByStatus(items, "completed"),
      approved: countByStatus(items, "approved"),
      failed: countByStatus(items, "failed"),
      total: items.length,
    };
  }, [items]);

  const recent = useMemo(() => items.slice(0, 5), [items]);

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Painel</h1>
        <p className="mt-2 max-w-2xl text-sm text-zinc-400 md:text-base">
          Visão geral das suas artes: volume do mês, pendências de aprovação e atalhos.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {[
          {
            label: "Artes este mês",
            value: loading ? "…" : String(stats.thisMonth),
            hint: loading
              ? "Carregando…"
              : `${stats.total} no total · ${stats.approved} aprovadas`,
          },
          {
            label: "Aguardando aprovação",
            value: loading ? "…" : String(stats.pending),
            hint:
              stats.pending > 0
                ? "Abra Aprovações para revisar e liberar o download."
                : "Nenhuma arte pendente no momento.",
          },
          {
            label: "Aprovadas",
            value: loading ? "…" : String(stats.approved),
            hint:
              stats.failed > 0
                ? `${stats.failed} falha(s) no histórico.`
                : "Pacotes prontos para baixar no histórico.",
          },
        ].map((c) => (
          <div key={c.label} className="card-surface rounded-2xl p-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{c.label}</p>
            <p className="mt-2 text-3xl font-bold text-white">{c.value}</p>
            <p className="mt-3 text-sm text-zinc-500">{c.hint}</p>
          </div>
        ))}
      </div>

      <div className="card-surface flex flex-col gap-6 rounded-2xl p-8 md:flex-row md:items-center md:justify-between">
        <div className="flex gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-accent-600/20 text-accent-400">
            <Sparkles className="h-7 w-7" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">Próximo passo: gerar uma arte</h2>
            <p className="mt-1 max-w-xl text-sm text-zinc-400">
              Envie a referência, escolha estilo e paleta. A saída são os 4 painéis — depois aprove e
              baixe o ZIP no histórico.
            </p>
          </div>
        </div>
        <Link
          href="/criacao"
          className="btn-primary inline-flex shrink-0 items-center justify-center gap-2 self-start md:self-center"
        >
          Abrir criação de artes
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Link
          href="/aprovacoes"
          className="card-surface flex items-center gap-4 rounded-2xl p-5 transition hover:border-accent-500/30"
        >
          <CircleCheck className="h-6 w-6 shrink-0 text-emerald-400" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-white">Aprovações</p>
            <p className="text-sm text-zinc-400">
              {loading ? "…" : `${stats.pending} pendente(s)`}
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-zinc-500" />
        </Link>
        <Link
          href="/historico"
          className="card-surface flex items-center gap-4 rounded-2xl p-5 transition hover:border-accent-500/30"
        >
          <History className="h-6 w-6 shrink-0 text-accent-400" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-white">Histórico de artes</p>
            <p className="text-sm text-zinc-400">
              {loading ? "…" : `${stats.total} geração(ões)`}
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-zinc-500" />
        </Link>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">
            Recentes
          </h2>
          <Link href="/historico" className="text-xs font-medium text-accent-400 hover:text-accent-300">
            Ver todas
          </Link>
        </div>

        {loading ? (
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-surface-950/50 px-6 py-8 text-sm text-zinc-400">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
            Carregando gerações…
          </div>
        ) : recent.length === 0 ? (
          <div className="card-surface rounded-2xl p-6 text-sm text-zinc-400">
            Nenhuma geração ainda.{" "}
            <Link href="/criacao" className="font-semibold text-accent-400 hover:text-accent-300">
              Criar a primeira arte
            </Link>
          </div>
        ) : (
          <ul className="space-y-2">
            {recent.map((row) => (
              <li key={row.id}>
                <Link
                  href={`/criacao?id=${row.id}`}
                  className="card-surface flex items-center gap-3 rounded-xl px-4 py-3 transition hover:border-white/20"
                >
                  <span className="font-mono text-xs text-zinc-500">#{row.id}</span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      row.status === "approved"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : row.status === "completed"
                          ? "bg-sky-500/15 text-sky-300"
                          : row.status === "failed"
                            ? "bg-red-500/15 text-red-300"
                            : "bg-zinc-500/15 text-zinc-300"
                    }`}
                  >
                    {statusLabel(row.status)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-zinc-200">
                    {formatShirtModel(row.shirtModel)}
                    {row.ownerEmail
                      ? ` · ${row.ownerName?.trim() || row.ownerEmail}`
                      : ""}
                  </span>
                  <span className="hidden shrink-0 text-xs text-zinc-500 sm:inline">
                    {formatWhen(row.createdAt)}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
