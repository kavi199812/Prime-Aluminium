/**
 * Single API client. Sanctum stateful SPA cookie auth:
 *  - cookies only (credentials: "include"); NEVER store tokens in localStorage/sessionStorage
 *  - CSRF: fetch /sanctum/csrf-cookie, echo XSRF-TOKEN cookie in X-XSRF-TOKEN header
 */
const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

function readXsrf(): string | undefined {
  const m = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : undefined;
}

export class ApiError extends Error {
  constructor(public status: number, public body: unknown) {
    super(`API error ${status}`);
  }
}

export async function ensureCsrf(): Promise<void> {
  await fetch(`${BASE}/sanctum/csrf-cookie`, { credentials: "include" });
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  if (method !== "GET" && !readXsrf()) await ensureCsrf();

  const res = await fetch(`${BASE}/api/v1${path}`, {
    ...init,
    method,
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-Requested-With": "XMLHttpRequest",
      ...(method !== "GET" ? { "X-XSRF-TOKEN": readXsrf() ?? "" } : {}),
      ...init.headers,
    },
  });

  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body);
  return body as T;
}
