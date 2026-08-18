"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Menu, X } from "lucide-react";
import AppSidebar from "./AppSidebar";
import { getAuthToken } from "@/lib/auth";
import { PRODUCT_NAME } from "@/lib/product";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (!getAuthToken()) {
      router.replace(`/login?next=${encodeURIComponent(pathname || "/criacao")}`);
      return;
    }
    queueMicrotask(() => setReady(true));
  }, [router, pathname]);

  useEffect(() => {
    queueMicrotask(() => setMobileOpen(false));
  }, [pathname]);

  if (!ready) {
    return (
      <div className="flex min-h-screen min-h-dvh items-center justify-center bg-[var(--app-canvas)] text-sm text-zinc-400">
        Carregando…
      </div>
    );
  }

  return (
    <div className="flex min-h-screen min-h-dvh bg-[var(--app-canvas)]">
      <div className="hidden md:block">
        <AppSidebar collapsed={collapsed} onToggleCollapse={() => setCollapsed((v) => !v)} />
      </div>

      <div className="fixed left-0 right-0 top-0 z-30 flex items-center justify-between border-b border-[var(--color-border-subtle)] bg-surface-900/95 px-4 py-3 backdrop-blur md:hidden">
        <span className="text-sm font-semibold text-white">{PRODUCT_NAME}</span>
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="rounded-lg bg-surface-800 p-2 text-zinc-200"
          aria-label={mobileOpen ? "Fechar menu" : "Abrir menu"}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/70"
            aria-label="Fechar"
            onClick={() => setMobileOpen(false)}
          />
          <div className="absolute left-0 top-0 flex h-full w-[min(20rem,92vw)] flex-col shadow-2xl">
            <AppSidebar mobile onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      ) : null}

      <main className="min-w-0 flex-1 overflow-auto pt-[3.25rem] md:pt-0">
        <div className="mx-auto max-w-[1600px] px-4 py-6 md:px-8 md:py-8">{children}</div>
      </main>
    </div>
  );
}
