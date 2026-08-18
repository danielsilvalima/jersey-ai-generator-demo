import Link from "next/link";
import { PRODUCT_NAME } from "@/lib/product";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen min-h-dvh flex-col bg-[var(--app-canvas)]">
      <header className="sticky top-0 z-20 border-b border-white/5 bg-surface-950/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 md:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="text-base font-bold tracking-tight gradient-text">{PRODUCT_NAME}</span>
          </Link>
          <nav className="flex items-center gap-2 text-sm">
            <Link
              href="/login"
              className="rounded-lg px-3 py-2 font-medium text-zinc-300 transition hover:bg-white/5 hover:text-white"
            >
              Entrar
            </Link>
            <Link
              href="/cadastro"
              className="btn-primary !py-2 !text-sm"
            >
              Criar conta
            </Link>
          </nav>
        </div>
      </header>
      <div className="flex-1">{children}</div>
      <footer className="border-t border-white/5 bg-surface-900/50 py-10 text-center text-xs text-zinc-500">
        © {new Date().getFullYear()} {PRODUCT_NAME}. Demo de moldes de camisa de futebol para sublimação.
      </footer>
    </div>
  );
}
