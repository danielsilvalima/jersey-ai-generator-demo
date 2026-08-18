import Link from "next/link";
import { ArrowRight, CheckCircle2, Layers, Palette, Shirt, Sparkles, Zap } from "lucide-react";
import { PRODUCT_NAME, PRODUCT_TAGLINE } from "@/lib/product";

const fluxo = [
  { passo: 1, titulo: "Descreva a ideia", texto: "Você descreve o visual da camisa de futebol em palavras." },
  {
    passo: 2,
    titulo: "Montagem técnica automática",
    texto: "Estilo, paleta e regras de molde (frente, costas e mangas) entram no prompt de produção.",
  },
  {
    passo: 3,
    titulo: "Arte + mockup",
    texto: "Painéis 2D para sublimação e prévia para conferir o uniforme.",
  },
  { passo: 4, titulo: "Aprovação", texto: "Revise a arte antes de baixar os arquivos finais." },
  {
    passo: 5,
    titulo: "Entrega e produção",
    texto: "Arquivos de molde prontos para a gráfica de sublimação total.",
  },
] as const;

const superficies = ["Frente", "Costas", "Manga esquerda", "Manga direita"] as const;

const formatos = ["PNG 300 DPI", "PDF matriz", "Mockup JPG", "Pacote ZIP"] as const;

export default function HomePage() {
  return (
    <div className="hero-mesh">
      <section className="mx-auto max-w-6xl px-4 pb-20 pt-12 md:px-6 md:pb-28 md:pt-16">
        <div className="mx-auto max-w-3xl text-center">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--color-border-subtle)] bg-surface-900/60 px-4 py-1.5 text-xs font-medium uppercase tracking-widest text-accent-300">
            <Zap className="h-3.5 w-3.5" />
            Moldes de camisa de futebol com IA
          </p>
          <h1 className="text-balance text-4xl font-extrabold tracking-tight text-white md:text-5xl lg:text-6xl">
            Do prompt ao{" "}
            <span className="gradient-text">molde</span> de sublimação
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-pretty text-lg leading-relaxed text-zinc-400">
            {PRODUCT_TAGLINE}
          </p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Link href="/cadastro" className="btn-primary px-8 py-3 text-base">
              Começar agora
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="btn-ghost border-white/15 px-8 py-3 text-base text-white"
            >
              Já tenho conta
            </Link>
          </div>
        </div>

        <div className="mx-auto mt-20 grid max-w-5xl gap-4 sm:grid-cols-3">
          {[
            {
              icon: Sparkles,
              t: "Prompt e estilo",
              d: "Descreva a camisa, escolha o estilo e gere os painéis do uniforme.",
            },
            {
              icon: Shirt,
              t: "Prévia do uniforme",
              d: "Confira frente, costas e mangas no layout de camisa de futebol.",
            },
            {
              icon: Layers,
              t: "Arquivos de produção",
              d: "Baixe o molde de sublimação total pronto para a gráfica.",
            },
          ].map((c) => (
            <div
              key={c.t}
              className="card-surface rounded-2xl p-6 text-left transition hover:border-[var(--color-border-strong)]"
            >
              <c.icon className="mb-4 h-8 w-8 text-accent-400" />
              <h3 className="font-semibold text-white">{c.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{c.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-white/5 bg-surface-950/80 py-16 md:py-24">
        <div className="mx-auto max-w-6xl px-4 md:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl font-bold text-white md:text-3xl">Fluxo do cliente</h2>
            <p className="mt-3 text-zinc-400">Da ideia ao molde de camisa de futebol pronto para sublimação.</p>
          </div>
          <ol className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-5 md:gap-4">
            {fluxo.map((f) => (
              <li
                key={f.passo}
                className="relative flex flex-col rounded-2xl border border-white/8 bg-surface-900/40 p-5 text-left"
              >
                <span className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-accent-600/20 text-sm font-bold text-accent-300">
                  {f.passo}
                </span>
                <span className="font-semibold text-white">{f.titulo}</span>
                <span className="mt-2 text-sm leading-relaxed text-zinc-500">{f.texto}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="py-16 md:py-20">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 md:grid-cols-2 md:px-6 md:gap-16">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-bold text-white">
              <Palette className="h-7 w-7 text-accent-400" />
              Layout de uniforme
            </h2>
            <p className="mt-4 text-zinc-400">
              Costas no padrão de futebol (time, número grande, jogador) e frente com margem visível
              nos quatro lados — molde de sublimação, não arte genérica.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-zinc-300">
              {["Prompt e biblioteca de estilos", "Painéis frente, costas e mangas", "Aprovação antes do download"].map(
                (t) => (
                  <li key={t} className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400/90" />
                    {t}
                  </li>
                ),
              )}
            </ul>
          </div>
          <div className="card-surface rounded-2xl p-8">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">
              Painéis do molde
            </h3>
            <div className="mt-4 flex flex-wrap gap-2">
              {superficies.map((s) => (
                <span
                  key={s}
                  className="rounded-lg border border-white/10 bg-surface-950/80 px-3 py-1.5 text-sm text-zinc-200"
                >
                  {s}
                </span>
              ))}
            </div>
            <h3 className="mt-8 text-sm font-semibold uppercase tracking-wider text-zinc-500">
              Formatos de exportação
            </h3>
            <div className="mt-4 flex flex-wrap gap-2">
              {formatos.map((s) => (
                <span
                  key={s}
                  className="rounded-lg border border-accent-500/20 bg-accent-600/10 px-3 py-1.5 text-sm text-accent-200"
                >
                  {s}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-white/5 bg-gradient-to-b from-surface-900/50 to-surface-950 py-16">
        <div className="mx-auto max-w-3xl px-4 text-center md:px-6">
          <h2 className="text-2xl font-bold text-white">Pronto para gerar o primeiro molde?</h2>
          <p className="mt-3 text-zinc-400">
            Acesse o {PRODUCT_NAME} e crie artes de camisa de futebol em minutos.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/cadastro" className="btn-primary px-8 py-3 text-base">
              Criar conta grátis
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
