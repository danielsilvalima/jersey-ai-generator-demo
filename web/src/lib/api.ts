import { API_BASE_URL } from "./config";
import { getAuthToken } from "./auth";

export type ApiFetchOptions = RequestInit & {
  token?: string | null;
  json?: unknown;
  formData?: FormData;
};

function getBrowserToken(): string | null {
  return getAuthToken();
}

export async function apiFetch(
  path: string,
  options: ApiFetchOptions = {},
): Promise<Response> {
  const {
    token = getBrowserToken(),
    json,
    formData,
    headers: initHeaders,
    ...rest
  } = options;

  const headers = new Headers(initHeaders ?? undefined);
  headers.set("Accept", "application/json");
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const init: RequestInit = { ...rest, headers };

  if (formData !== undefined) {
    init.body = formData;
  } else if (json !== undefined) {
    headers.set("Content-Type", "application/json");
    init.body = JSON.stringify(json);
  }

  return fetch(`${API_BASE_URL}${path}`, init);
}

export type ReadApiJsonResult<T> = {
  data: T | undefined;
  /** `true` quando o corpo não era JSON válido (evita quebrar a página e dispara mensagem genérica). */
  parseError: boolean;
};

/**
 * Lê o corpo como JSON sem lançar exceção — respostas HTML ou texto de proxy não derrubam o React.
 */
export async function readApiJson<T>(res: Response): Promise<ReadApiJsonResult<T>> {
  const text = await res.text();
  if (!text.trim()) {
    return { data: undefined, parseError: false };
  }
  try {
    return { data: JSON.parse(text) as T, parseError: false };
  } catch {
    return { data: undefined, parseError: true };
  }
}

function collectMessagesFromUnknownBody(body: unknown): string[] {
  if (!body || typeof body !== "object") return [];
  const o = body as Record<string, unknown>;
  const out: string[] = [];

  if (typeof o.message === "string" && o.message.trim()) {
    out.push(o.message.trim());
  }

  const errors = o.errors;
  if (Array.isArray(errors)) {
    for (const item of errors) {
      if (item && typeof item === "object" && "message" in item) {
        const m = (item as { message?: unknown }).message;
        if (typeof m === "string" && m.trim()) out.push(m.trim());
      } else if (typeof item === "string" && item.trim()) {
        out.push(item.trim());
      }
    }
  } else if (errors && typeof errors === "object") {
    for (const v of Object.values(errors)) {
      if (Array.isArray(v)) {
        for (const m of v) {
          if (typeof m === "string" && m.trim()) out.push(m.trim());
        }
      } else if (typeof v === "string" && v.trim()) {
        out.push(v.trim());
      }
    }
  }

  const data = o.data;
  if (data && typeof data === "object") {
    const d = data as Record<string, unknown>;
    if (typeof d.error === "string" && d.error.trim()) out.push(d.error.trim());
    if (typeof d.message === "string" && d.message.trim()) out.push(d.message.trim());
  }

  return out;
}

/**
 * Mensagem em português para o usuário final, a partir do status HTTP e do JSON da API (Adonis/Vine ou similar).
 */
export function getApiUserMessage(
  res: Response,
  body: unknown,
  options: { parseError: boolean },
): string {
  const fromBody = collectMessagesFromUnknownBody(body);
  if (fromBody.length) {
    const unique = [...new Set(fromBody)];
    return unique.slice(0, 4).join(" ");
  }

  if (options.parseError) {
    return "O servidor devolveu uma resposta que não conseguimos interpretar (não é JSON válido). Confira se a API está em execução e na versão correta, ou tente de novo em instantes.";
  }

  switch (res.status) {
    case 401:
      return "Sessão expirada ou acesso não autorizado. Entre novamente com seu e-mail e senha.";
    case 403:
      return "Você não tem permissão para esta ação.";
    case 404:
      return "O recurso solicitado não foi encontrado no servidor.";
    case 422:
      return "Alguns dados enviados não foram aceitos. Confira os campos e tente novamente.";
      case 429:
      return "Limite de gerações atingido. Recarregue os créditos do motor de imagens e tente gerar novamente.";
    case 502:
    case 503:
      return "O serviço está temporariamente indisponível. Tente de novo em alguns minutos.";
    default:
      if (res.status >= 500) {
        return "O servidor encontrou um erro ao processar seu pedido. Tente novamente em instantes. Se persistir, avise o suporte.";
      }
      if (res.status >= 400) {
        return `Não foi possível concluir a operação (código ${res.status}). Tente de novo.`;
      }
      return "Não foi possível concluir a operação. Tente de novo.";
  }
}

/** Mensagem quando `fetch` falha antes de receber resposta (rede, CORS, API parada). */
export function getNetworkErrorMessage(err: unknown): string {
  if (err instanceof TypeError && /fetch|network|failed/i.test(String(err.message))) {
    return "Não foi possível conectar ao servidor. Verifique sua internet e se a API está rodando (por exemplo em http://localhost:3339), depois tente de novo.";
  }
  return "Ocorreu um erro inesperado ao comunicar com o servidor. Tente de novo.";
}
