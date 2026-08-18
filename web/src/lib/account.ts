import { apiFetch, getApiUserMessage, getNetworkErrorMessage, readApiJson } from "@/lib/api";

export type UserRole = "administrador" | "administrativo";

export type AccountUser = {
  id: number;
  fullName: string | null;
  email: string;
  role: UserRole;
  createdAt?: string;
  updatedAt?: string;
  initials?: string;
};

function unwrapData(root: unknown): unknown {
  let current = root;
  for (let i = 0; i < 3; i++) {
    if (!current || typeof current !== "object" || Array.isArray(current)) break;
    if (!("data" in current)) break;
    const next = (current as { data?: unknown }).data;
    if (next === undefined) break;
    current = next;
  }
  return current;
}

export function normalizeAccountUser(raw: unknown): AccountUser | null {
  const payload = unwrapData(raw);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const o = payload as Record<string, unknown>;
  const idRaw = o.id;
  const id = typeof idRaw === "number" ? idRaw : typeof idRaw === "string" ? Number(idRaw) : NaN;
  const email = o.email;
  if (!Number.isFinite(id) || typeof email !== "string") return null;

  const roleRaw = o.role;
  const role: UserRole =
    roleRaw === "administrador" || roleRaw === "administrativo" ? roleRaw : "administrativo";

  return {
    id,
    email,
    role,
    fullName: typeof o.fullName === "string" ? o.fullName : null,
    createdAt: typeof o.createdAt === "string" ? o.createdAt : undefined,
    updatedAt: typeof o.updatedAt === "string" ? o.updatedAt : undefined,
    initials: typeof o.initials === "string" ? o.initials : undefined,
  };
}

export function roleLabel(role: UserRole): string {
  return role === "administrador" ? "Administrador" : "Administrativo";
}

export async function fetchAccountProfile(
  token: string,
): Promise<
  | { ok: true; user: AccountUser }
  | { ok: false; message: string; unauthorized?: true }
> {
  try {
    const res = await apiFetch("/api/v1/account/profile", { token });
    if (res.status === 401) {
      return { ok: false, message: "", unauthorized: true };
    }
    const { data: root, parseError } = await readApiJson<unknown>(res);
    if (!res.ok) {
      return { ok: false, message: getApiUserMessage(res, root, { parseError }) };
    }
    const user = normalizeAccountUser(root);
    if (!user) {
      return { ok: false, message: "Resposta inválida ao carregar perfil." };
    }
    return { ok: true, user };
  } catch (err) {
    return { ok: false, message: getNetworkErrorMessage(err) };
  }
}
