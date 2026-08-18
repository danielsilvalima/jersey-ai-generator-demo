import { apiFetch, getApiUserMessage, getNetworkErrorMessage, readApiJson } from "@/lib/api";

export type StudioGenerationRow = {
  id: number;
  prompt: string;
  status: string;
  style: string;
  shirtModel: string;
  createdAt?: string;
  updatedAt?: string;
  /** Backend: há matriz/painéis para montar thumb de UI */
  hasPreview?: boolean;
  matrizPngPath?: string | null;
  userId?: number;
  ownerName?: string | null;
  ownerEmail?: string | null;
};

const GENERATIONS_CACHE_TTL_MS = 30_000;
let generationsCache:
  | {
      token: string;
      expiresAt: number;
      items: StudioGenerationRow[];
    }
  | null = null;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeGenerationRow(raw: unknown): StudioGenerationRow | null {
  if (!isObject(raw)) return null;
  const id = raw.id;
  if (typeof id !== "number" || !Number.isFinite(id)) return null;
  return {
    id,
    prompt: typeof raw.prompt === "string" ? raw.prompt : "",
    status: typeof raw.status === "string" ? raw.status : "unknown",
    style: typeof raw.style === "string" ? raw.style : "-",
    shirtModel: typeof raw.shirtModel === "string" ? raw.shirtModel : "-",
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : undefined,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : undefined,
    hasPreview: typeof raw.hasPreview === "boolean" ? raw.hasPreview : undefined,
    matrizPngPath: typeof raw.matrizPngPath === "string" ? raw.matrizPngPath : null,
    userId: typeof raw.userId === "number" ? raw.userId : undefined,
    ownerName: typeof raw.ownerName === "string" ? raw.ownerName : null,
    ownerEmail: typeof raw.ownerEmail === "string" ? raw.ownerEmail : null,
  };
}

function invalidateGenerationsCache() {
  generationsCache = null;
}

/** Aceita `{ data: [...] }` (Adonis wrap) ou array raiz `[...]`. */
export function normalizeGenerationList(root: unknown): StudioGenerationRow[] {
  const fromArray = (arr: unknown[]): StudioGenerationRow[] =>
    arr.map(sanitizeGenerationRow).filter((row): row is StudioGenerationRow => row !== null);

  if (Array.isArray(root)) {
    return fromArray(root);
  }
  if (isObject(root)) {
    const data = (root as { data?: unknown }).data;
    if (Array.isArray(data)) {
      return fromArray(data);
    }
  }
  return [];
}

/** Aceita `{ data: {...} }` ou objeto raiz. */
export function normalizeGenerationItem<T extends { id?: number }>(root: unknown): T | null {
  if (!root || typeof root !== "object") return null;
  if (Array.isArray(root)) return null;
  const obj = root as Record<string, unknown>;
  if (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)) {
    return obj.data as T;
  }
  if (typeof obj.id === "number") {
    return root as T;
  }
  return null;
}

/** Falha do motor pode vir `{ data: { error, generation } }`. */
export function generationFromErrorBody<T extends { id?: number }>(root: unknown): T | null {
  if (!root || typeof root !== "object" || Array.isArray(root)) return null;
  const obj = root as Record<string, unknown>;
  const data = obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)
    ? (obj.data as Record<string, unknown>)
    : obj;
  const nested = data.generation;
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    return nested as T;
  }
  return null;
}

export async function fetchStudioGenerations(
  authToken: string,
): Promise<
  | { ok: true; items: StudioGenerationRow[] }
  | { ok: false; message: string; unauthorized?: true }
> {
  const now = Date.now();
  if (
    generationsCache &&
    generationsCache.token === authToken &&
    generationsCache.expiresAt > now
  ) {
    return { ok: true, items: generationsCache.items };
  }

  try {
    const res = await apiFetch("/api/v1/studio/generations", { token: authToken });
    if (res.status === 401) {
      return { ok: false, message: "", unauthorized: true };
    }
    const { data: root, parseError } = await readApiJson<unknown>(res);
    if (!res.ok) {
      return { ok: false, message: getApiUserMessage(res, root, { parseError }) };
    }
    const items = normalizeGenerationList(root);
    generationsCache = {
      token: authToken,
      expiresAt: now + GENERATIONS_CACHE_TTL_MS,
      items,
    };
    return { ok: true, items };
  } catch (err) {
    return { ok: false, message: getNetworkErrorMessage(err) };
  }
}

export type StudioGenerationDetail = StudioGenerationRow & {
  enrichedPrompt?: string | null;
  ideogramPrompt?: string | null;
  brandPalette?: { primaria: string; secundaria: string; destaque: string };
  artPngPath?: string | null;
  mockupJpgPath?: string | null;
  matrizPngPath?: string | null;
  ideogramWarning?: string | null;
  clientBrief?: Record<string, string | undefined> | null;
  elementPositions?: Record<string, boolean> | null;
  moldPanels?: Record<string, boolean> | null;
  extraAssets?: {
    assets?: Array<{
      id: string;
      clientUploadKey?: string;
      kind?: string;
      file?: { filename?: string };
      placement?: Record<string, unknown>;
      zIndex?: number;
      opacity?: number;
      instruction?: string;
    }>;
  } | null;
  productType?: "football_kit" | "normal_shirt" | null;
  moldOnly?: boolean | null;
};

export async function regenerateStudioGeneration(
  authToken: string,
  generationId: number,
  body?: { formData?: FormData; json?: unknown },
): Promise<
  | { ok: true; row: StudioGenerationDetail }
  | { ok: false; message: string; unauthorized?: true; row?: StudioGenerationDetail }
> {
  try {
    const res = await apiFetch(`/api/v1/studio/generations/${generationId}/regenerate`, {
      method: "POST",
      token: authToken,
      formData: body?.formData,
      json: body?.json,
    });
    if (res.status === 401) {
      return { ok: false, message: "", unauthorized: true };
    }
    const { data: root, parseError } = await readApiJson<unknown>(res);
    if (!res.ok) {
      const failed = generationFromErrorBody<StudioGenerationDetail>(root);
      return {
        ok: false,
        message: getApiUserMessage(res, root, { parseError }),
        row: failed?.id ? failed : undefined,
      };
    }
    const row = normalizeGenerationItem<StudioGenerationDetail>(root);
    if (!row?.id) {
      return { ok: false, message: "Resposta inválida ao regenerar." };
    }
    invalidateGenerationsCache();
    return { ok: true, row };
  } catch (err) {
    return { ok: false, message: getNetworkErrorMessage(err) };
  }
}

export async function approveStudioGeneration(
  authToken: string,
  generationId: number,
): Promise<
  | { ok: true; row: StudioGenerationRow }
  | { ok: false; message: string; unauthorized?: true }
> {
  try {
    const res = await apiFetch(`/api/v1/studio/generations/${generationId}/approve`, {
      method: "POST",
      token: authToken,
    });
    if (res.status === 401) {
      return { ok: false, message: "", unauthorized: true };
    }
    const { data: root, parseError } = await readApiJson<unknown>(res);
    if (!res.ok) {
      return { ok: false, message: getApiUserMessage(res, root, { parseError }) };
    }
    const row = normalizeGenerationItem<StudioGenerationRow>(root);
    if (!row?.id) {
      return { ok: false, message: "Resposta inválida ao aprovar." };
    }
    invalidateGenerationsCache();
    return { ok: true, row };
  } catch (err) {
    return { ok: false, message: getNetworkErrorMessage(err) };
  }
}

/**
 * Baixa o ZIP da geração (só funciona com status `approved` no backend).
 */
export async function downloadStudioGenerationZip(
  authToken: string,
  generationId: number,
): Promise<{ ok: true } | { ok: false; message: string; unauthorized?: true }> {
  try {
    const res = await apiFetch(`/api/v1/studio/generations/${generationId}/download`, {
      token: authToken,
    });
    if (res.status === 401) {
      return { ok: false, message: "", unauthorized: true };
    }
    if (!res.ok) {
      const { data: body, parseError } = await readApiJson<{ data?: { error?: string } }>(res);
      return { ok: false, message: getApiUserMessage(res, body, { parseError }) };
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pacote-geracao-${generationId}.zip`;
    a.click();
    URL.revokeObjectURL(url);
    return { ok: true };
  } catch (err) {
    return { ok: false, message: getNetworkErrorMessage(err) };
  }
}
