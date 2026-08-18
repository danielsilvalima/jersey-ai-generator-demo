"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, EyeOff, Shirt } from "lucide-react";
import { useFeedback } from "@/components/feedback/feedback-provider";
import { apiFetch, readApiJson } from "@/lib/api";
import { setAuthToken } from "@/lib/auth";
import { PRODUCT_NAME, PRODUCT_TAGLINE } from "@/lib/product";

export default function CadastroPage() {
  const router = useRouter();
  const feedback = useFeedback();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiFetch("/api/v1/auth/signup", {
        method: "POST",
        json: {
          fullName: fullName.trim(),
          email,
          password,
          passwordConfirmation,
        },
        token: null,
      });
      const { data: body, parseError } = await readApiJson<{
        data?: { token?: string };
        token?: string;
        errors?: { message: string }[];
      }>(res);
      if (!res.ok) {
        feedback.apiError(res, body, { parseError });
        return;
      }
      const token = body?.data?.token ?? body?.token;
      if (!token) {
        feedback.error("Não foi possível concluir o cadastro. Tente de novo ou entre em contato com o suporte.");
        return;
      }
      setAuthToken(token);
      feedback.success("Conta criada. Abrindo a criação de artes…");
      router.push("/criacao");
    } catch (err) {
      feedback.networkError(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-8rem)] flex-col lg:grid lg:min-h-[calc(100vh-5rem)] lg:grid-cols-2">
      <div className="relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="absolute inset-0 hero-mesh opacity-90" />
        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-400 to-accent-600 shadow-lg">
              <Shirt className="h-6 w-6 text-white" />
            </div>
            <span className="text-xl font-bold gradient-text">{PRODUCT_NAME}</span>
          </div>
          <h1 className="mt-14 max-w-md text-4xl font-extrabold leading-tight tracking-tight text-white">
            Comece a gerar moldes de camisa de futebol para sublimação.
          </h1>
          <p className="mt-6 max-w-sm text-base leading-relaxed text-zinc-400">{PRODUCT_TAGLINE}</p>
        </div>
        <div className="relative z-10 rounded-2xl border border-white/10 bg-surface-900/50 p-6 backdrop-blur">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Incluído no fluxo</p>
          <ul className="mt-3 space-y-2 text-sm text-zinc-300">
            <li>Campo de prompt e biblioteca de estilos</li>
            <li>Painéis de camisa de futebol (frente, costas e mangas)</li>
            <li>Prévia, aprovação e download do molde</li>
          </ul>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-center px-4 py-12 md:px-8 lg:py-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <p className="text-xs font-semibold uppercase tracking-widest text-accent-400">
              {PRODUCT_NAME}
            </p>
            <h2 className="mt-2 text-2xl font-bold text-white">Criar conta</h2>
          </div>
          <div className="hidden lg:block">
            <h2 className="text-2xl font-bold text-white">Criar conta</h2>
            <p className="mt-2 text-sm text-zinc-400">
              Em poucos passos você acessa o painel e a criação de artes.
            </p>
          </div>

          <form className="mt-8 space-y-4" onSubmit={onSubmit}>
            <label className="block space-y-2">
              <span className="text-sm font-medium text-zinc-300">Nome completo</span>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="input-dark"
                placeholder="Como devemos chamar você"
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium text-zinc-300">E-mail</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-dark"
                placeholder="voce@marca.com.br"
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium text-zinc-300">Senha (8–32 caracteres)</span>
              <div className="relative">
                <input
                  type={showPw ? "text" : "password"}
                  required
                  minLength={8}
                  maxLength={32}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-dark pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-2 text-zinc-500 hover:bg-white/5 hover:text-zinc-300"
                  aria-label={showPw ? "Ocultar senha" : "Mostrar senha"}
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium text-zinc-300">Confirmar senha</span>
              <input
                type="password"
                required
                minLength={8}
                maxLength={32}
                autoComplete="new-password"
                value={passwordConfirmation}
                onChange={(e) => setPasswordConfirmation(e.target.value)}
                className="input-dark"
              />
            </label>
            <button type="submit" disabled={loading} className="btn-primary mt-2 w-full py-3 text-base">
              {loading ? "Criando conta…" : "Criar conta"}
            </button>
          </form>

          <p className="mt-8 text-center text-sm text-zinc-500">
            Já tem conta?{" "}
            <Link href="/login" className="font-semibold text-accent-400 hover:text-accent-300">
              Entrar
            </Link>
          </p>
          <p className="mt-6 text-center">
            <Link href="/" className="text-sm text-zinc-500 hover:text-zinc-300">
              ← Voltar ao site
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
