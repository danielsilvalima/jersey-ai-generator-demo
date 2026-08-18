"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronRight,
  History,
  LogOut,
  Menu,
  Shirt,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { clearAuthToken, getAuthToken } from "@/lib/auth";
import { apiFetch } from "@/lib/api";
import { PRODUCT_NAME } from "@/lib/product";

const nav = [
  { href: "/criacao", label: "Criação de artes", icon: Sparkles },
  { href: "/historico", label: "Histórico de artes", icon: History },
] as const;

type SidebarProps = {
  mobile?: boolean;
  onNavigate?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
};

export default function AppSidebar({
  mobile = false,
  onNavigate,
  collapsed = false,
  onToggleCollapse,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsedInner, setCollapsedInner] = useState(false);
  const isCollapsed = !mobile && (onToggleCollapse ? collapsed : collapsedInner);
  const toggle = onToggleCollapse ?? (() => setCollapsedInner((v) => !v));

  async function logout() {
    const token = getAuthToken();
    if (token) {
      try {
        await apiFetch("/api/v1/account/logout", { method: "POST", token });
      } catch {
        /* ignora falha de rede no logout */
      }
    }
    clearAuthToken();
    onNavigate?.();
    router.push("/login");
  }

  return (
    <aside
      className={`${
        mobile ? "h-full w-full" : isCollapsed ? "w-[4.5rem]" : "w-64"
      } flex shrink-0 flex-col overflow-hidden border-r border-[var(--color-border-subtle)] bg-surface-900 transition-[width] duration-200 ${
        mobile ? "" : "min-h-screen"
      }`}
    >
      <div className="shrink-0 border-b border-[var(--color-border-subtle)] p-5">
        <div
          className={`flex items-center ${isCollapsed ? "justify-center" : "justify-between"} gap-2`}
        >
          <Link
            href="/criacao"
            prefetch={false}
            onClick={onNavigate}
            className={`flex items-center gap-3 ${isCollapsed ? "justify-center" : ""}`}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-accent-400 to-accent-600 shadow-lg shadow-orange-900/40">
              <Shirt className="h-5 w-5 text-white" aria-hidden />
            </div>
            {!isCollapsed ? (
              <div className="min-w-0">
                <p className="truncate text-lg font-bold tracking-tight gradient-text">
                  {PRODUCT_NAME}
                </p>
                <p className="truncate text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  Criação de artes
                </p>
              </div>
            ) : null}
          </Link>
          {!mobile ? (
            <button
              type="button"
              onClick={toggle}
              className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/5 hover:text-white"
              title={isCollapsed ? "Expandir menu" : "Recolher menu"}
            >
              <Menu className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>

      <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain p-3">
        <p
          className={`mb-1 px-3 text-[10px] font-semibold uppercase tracking-widest text-zinc-500 ${isCollapsed ? "sr-only" : ""}`}
        >
          Área do cliente
        </p>
        {nav.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={false}
              onClick={onNavigate}
              title={isCollapsed ? item.label : undefined}
              className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? "border border-[var(--color-border-strong)] bg-accent-600/15 text-accent-300"
                  : "border border-transparent text-zinc-400 hover:bg-white/5 hover:text-zinc-100"
              } ${isCollapsed ? "justify-center" : ""}`}
            >
              <Icon className="h-[18px] w-[18px] shrink-0 opacity-90" />
              {!isCollapsed ? (
                <>
                  <span className="flex-1 truncate">{item.label}</span>
                  <ChevronRight
                    className={`h-3.5 w-3.5 shrink-0 opacity-0 transition group-hover:opacity-60 ${active ? "opacity-60" : ""}`}
                  />
                </>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto shrink-0 border-t border-[var(--color-border-subtle)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={logout}
          title={isCollapsed ? "Sair" : undefined}
          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-400 transition hover:bg-red-500/10 hover:text-red-300 ${isCollapsed ? "justify-center" : ""}`}
        >
          <LogOut className="h-[18px] w-[18px] shrink-0" />
          {!isCollapsed ? "Sair" : null}
        </button>
      </div>
    </aside>
  );
}
