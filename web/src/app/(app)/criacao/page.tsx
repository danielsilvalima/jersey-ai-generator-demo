"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";

const CriacaoClient = dynamic(() => import("./criacao-client"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-zinc-500">
      Carregando criação de artes…
    </div>
  ),
});

export default function CriacaoPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-zinc-500">
          Carregando criação de artes…
        </div>
      }
    >
      <CriacaoClient />
    </Suspense>
  );
}
