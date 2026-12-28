import axios, { AxiosError } from "axios";

/**
 * Single API client for Laravel Sanctum stateful SPA auth.
 *  - withCredentials: send/receive the HttpOnly session cookie
 *  - withXSRFToken: axios copies the XSRF-TOKEN cookie into X-XSRF-TOKEN on every request
 *  - NEVER store tokens in localStorage/sessionStorage.
 */
const rawOrigin = process.env.NEXT_PUBLIC_API_URL;
// In production static build (single Hostinger domain), default to same-origin ("").
// In local `next dev`, default to Laravel on http://localhost:8000.
export const API_ORIGIN =
  rawOrigin === "same-origin" || rawOrigin === ""
    ? ""
    : rawOrigin ?? (process.env.NODE_ENV === "production" ? "" : "http://localhost:8000");

export const api = axios.create({
  baseURL: `${API_ORIGIN}/api/v1`,
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: "XSRF-TOKEN",
  xsrfHeaderName: "X-XSRF-TOKEN",
  headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
});

/** Authenticated URL to stream an expense supplier bill (PDF/Image) inline in a new tab. */
export function expenseAttachmentUrl(expenseId: number): string {
  return `${API_ORIGIN}/api/v1/expenses/${expenseId}/attachment`;
}

/** Must be called once before login (and any state-changing call after a session reset). */
export async function ensureCsrf(): Promise<void> {
  await axios.get(`${API_ORIGIN}/sanctum/csrf-cookie`, { withCredentials: true });
}

// Session expired mid-use -> back to login (the auth bootstrap calls /me and /login are excluded).
api.interceptors.response.use(
  (r) => r,
  (error: AxiosError) => {
    const url = error.config?.url ?? "";
    const isAuthCall = url.includes("/me") || url.includes("/login");
    if (
      typeof window !== "undefined" &&
      error.response?.status === 401 &&
      !isAuthCall &&
      window.location.pathname !== "/login"
    ) {
      window.location.assign("/login");
    }
    return Promise.reject(error);
  },
);

interface LaravelErrorBody {
  message?: string;
  errors?: Record<string, string[]>;
}

/** Turns any thrown error into a safe, human-readable message. */
export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<LaravelErrorBody>(error)) {
    const status = error.response?.status;
    if (!error.response) return "Cannot reach the server. Check your connection and try again.";
    if (status === 429) return "Too many attempts. Please wait a minute and try again.";
    if (status === 403) return "You do not have permission to perform this action.";
    if (status === 419) return "Your session expired. Please refresh the page and try again.";
    const first = error.response.data?.errors && Object.values(error.response.data.errors)[0]?.[0];
    return first ?? error.response.data?.message ?? "Something went wrong. Please try again.";
  }
  return "Something went wrong. Please try again.";
}
