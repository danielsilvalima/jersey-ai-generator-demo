import { apiFetch, getApiUserMessage, getNetworkErrorMessage, readApiJson } from "@/lib/api";
import { normalizeAccountUser, type AccountUser, type UserRole } from "@/lib/account";

function normalizeUserList(root: unknown): AccountUser[] {
  const list =
    root && typeof root === "object" && "data" in (root as object)
      ? (root as { data?: unknown }).data
      : root;
  if (!Array.isArray(list)) return [];
  return list.map(normalizeAccountUser).filter((u): u is AccountUser => u !== null);
}

export async function fetchUsers(
  token: string,
): Promise<
  | { ok: true; users: AccountUser[] }
  | { ok: false; message: string; unauthorized?: true }
> {
  try {
    const res = await apiFetch("/api/v1/users", { token });
    if (res.status === 401) {
      return { ok: false, message: "", unauthorized: true };
    }
    const { data: root, parseError } = await readApiJson<unknown>(res);
    if (!res.ok) {
      return { ok: false, message: getApiUserMessage(res, root, { parseError }) };
    }
    return { ok: true, users: normalizeUserList(root) };
  } catch (err) {
    return { ok: false, message: getNetworkErrorMessage(err) };
  }
}

export async function createUser(
  token: string,
  payload: {
    fullName: string;
    email: string;
    password: string;
    passwordConfirmation: string;
    role: UserRole;
  },
): Promise<
  | { ok: true; user: AccountUser }
  | { ok: false; message: string; unauthorized?: true }
> {
  try {
    const res = await apiFetch("/api/v1/users", {
      method: "POST",
      token,
      json: payload,
    });
    if (res.status === 401) {
      return { ok: false, message: "", unauthorized: true };
    }
    const { data: root, parseError } = await readApiJson<unknown>(res);
    if (!res.ok) {
      return { ok: false, message: getApiUserMessage(res, root, { parseError }) };
    }
    const user = normalizeAccountUser(root);
    if (!user) {
      return { ok: false, message: "Resposta inválida ao criar usuário." };
    }
    return { ok: true, user };
  } catch (err) {
    return { ok: false, message: getNetworkErrorMessage(err) };
  }
}

export async function updateUser(
  token: string,
  userId: number,
  payload: {
    fullName: string;
    email: string;
    role?: UserRole;
  },
): Promise<
  | { ok: true; user: AccountUser }
  | { ok: false; message: string; unauthorized?: true }
> {
  try {
    const res = await apiFetch(`/api/v1/users/${userId}`, {
      method: "PUT",
      token,
      json: payload,
    });
    if (res.status === 401) {
      return { ok: false, message: "", unauthorized: true };
    }
    const { data: root, parseError } = await readApiJson<unknown>(res);
    if (!res.ok) {
      return { ok: false, message: getApiUserMessage(res, root, { parseError }) };
    }
    const user = normalizeAccountUser(root);
    if (!user) {
      return { ok: false, message: "Resposta inválida ao atualizar usuário." };
    }
    return { ok: true, user };
  } catch (err) {
    return { ok: false, message: getNetworkErrorMessage(err) };
  }
}

export async function changeUserPassword(
  token: string,
  userId: number,
  payload: { password: string; passwordConfirmation: string },
): Promise<{ ok: true } | { ok: false; message: string; unauthorized?: true }> {
  try {
    const res = await apiFetch(`/api/v1/users/${userId}/password`, {
      method: "PATCH",
      token,
      json: payload,
    });
    if (res.status === 401) {
      return { ok: false, message: "", unauthorized: true };
    }
    const { data: root, parseError } = await readApiJson<unknown>(res);
    if (!res.ok) {
      return { ok: false, message: getApiUserMessage(res, root, { parseError }) };
    }
    void root;
    void parseError;
    return { ok: true };
  } catch (err) {
    return { ok: false, message: getNetworkErrorMessage(err) };
  }
}
