const KEY = "auth_token";

/**
 * localStorage is shared across tabs (middle-click / Ctrl+click on menu links).
 * sessionStorage was tab-scoped and caused new tabs to land on /login.
 */
export function setAuthToken(token: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, token);
  sessionStorage.removeItem(KEY);
}

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;

  const fromLocal = localStorage.getItem(KEY);
  if (fromLocal) return fromLocal;

  // One-time migration for sessions created before the storage change.
  const legacy = sessionStorage.getItem(KEY);
  if (legacy) {
    localStorage.setItem(KEY, legacy);
    sessionStorage.removeItem(KEY);
    return legacy;
  }

  return null;
}

export function clearAuthToken(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(KEY);
  sessionStorage.removeItem(KEY);
}
