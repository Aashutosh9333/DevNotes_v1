import type { MediaAsset, PaginationMeta } from "@/types";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:5000/api/v1"
).replace(/\/$/, "");

export interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  meta: PaginationMeta | null;
  error: { code: string; message: string; details?: unknown } | null;
}

export class ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;

  constructor(message: string, code: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export interface HealthStatus {
  service: string;
  status: "ok" | "degraded";
  database: "ok" | "unreachable";
  timestamp: string;
}

/* ------------------------------------------------------------------ */
/* Browser client: session cookie + CSRF header on mutations           */
/* ------------------------------------------------------------------ */

let csrfToken: string | null = null;
let csrfPromise: Promise<string> | null = null;

export async function fetchCsrfToken(force = false): Promise<string> {
  if (csrfToken && !force) return csrfToken;
  if (csrfPromise && !force) return csrfPromise;
  csrfPromise = (async () => {
    const response = await fetch(`${API_BASE_URL}/auth/csrf-token`, {
      credentials: "include",
      cache: "no-store",
    });
    const body = (await response.json().catch(() => null)) as ApiEnvelope<{
      csrfToken: string;
    }> | null;
    const token = body?.data?.csrfToken;
    if (!response.ok || !token) {
      throw new ApiError("Could not obtain a CSRF token.", "CSRF_FETCH_FAILED", response.status);
    }
    csrfToken = token;
    return token;
  })();
  try {
    return await csrfPromise;
  } finally {
    csrfPromise = null;
  }
}

export function clearCsrfToken(): void {
  csrfToken = null;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  formData?: FormData;
  /** Set false only for the two public no-CSRF endpoints. */
  csrf?: boolean;
}

async function rawRequest<T>(
  path: string,
  options: RequestOptions,
  retried = false,
): Promise<{ data: T; meta: PaginationMeta | null }> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET" && options.csrf !== false) {
    headers["x-csrf-token"] = await fetchCsrfToken(retried);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      credentials: "include",
      cache: "no-store",
      headers,
      body:
        options.formData ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
    });
  } catch {
    throw new ApiError(
      "Could not reach the DEVNOTES API. Is the backend running?",
      "NETWORK_ERROR",
      0,
    );
  }

  const envelope = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;

  if (!response.ok || !envelope?.success) {
    const code = envelope?.error?.code ?? "REQUEST_FAILED";
    // A stale CSRF token (e.g. after session rotation) gets one fresh retry.
    if (!retried && method !== "GET" && options.csrf !== false && response.status === 403) {
      clearCsrfToken();
      return rawRequest<T>(path, options, true);
    }
    throw new ApiError(
      envelope?.error?.message ?? `Request failed (${response.status}).`,
      code,
      response.status,
      envelope?.error?.details,
    );
  }

  return { data: envelope.data as T, meta: envelope.meta };
}

/** Browser-side request; unwraps the envelope and throws ApiError. */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { data } = await rawRequest<T>(path, options);
  return data;
}

/** Browser-side list request with pagination meta. */
export async function apiList<T>(
  path: string,
  options: RequestOptions = {},
): Promise<{ items: T[]; meta: PaginationMeta | null }> {
  const { data, meta } = await rawRequest<T[]>(path, options);
  return { items: Array.isArray(data) ? data : [], meta };
}

/**
 * Upload one file to POST /admin/media/upload with real progress.
 * fetch() cannot report upload progress, so this is XHR — same session
 * cookie (withCredentials) and CSRF header contract as rawRequest,
 * including the single fresh-token retry on a 403.
 */
export async function uploadMedia(
  file: File,
  options: { altText?: string; onProgress?: (percent: number) => void } = {},
  retried = false,
): Promise<MediaAsset> {
  const token = await fetchCsrfToken(retried);
  return new Promise<MediaAsset>((resolve, reject) => {
    const form = new FormData();
    form.append("file", file);
    if (options.altText) form.append("altText", options.altText.slice(0, 500));
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE_URL}/admin/media/upload`);
    xhr.withCredentials = true;
    xhr.setRequestHeader("x-csrf-token", token);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        options.onProgress?.(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };
    xhr.onerror = () =>
      reject(
        new ApiError("Could not reach the DEVNOTES API. Is the backend running?", "NETWORK_ERROR", 0),
      );
    xhr.onload = () => {
      let envelope: ApiEnvelope<MediaAsset> | null = null;
      try {
        envelope = JSON.parse(xhr.responseText) as ApiEnvelope<MediaAsset>;
      } catch {
        envelope = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && envelope?.success && envelope.data) {
        options.onProgress?.(100);
        resolve(envelope.data);
        return;
      }
      if (!retried && xhr.status === 403) {
        clearCsrfToken();
        uploadMedia(file, options, true).then(resolve, reject);
        return;
      }
      reject(
        new ApiError(
          envelope?.error?.message ?? `Upload failed (${xhr.status}).`,
          envelope?.error?.code ?? "REQUEST_FAILED",
          xhr.status,
          envelope?.error?.details,
        ),
      );
    };
    xhr.send(form);
  });
}

export function queryString(
  params: Record<string, string | number | boolean | undefined | null>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

/* ------------------------------------------------------------------ */
/* Server-side fetch for public pages: tolerates the API being down    */
/* ------------------------------------------------------------------ */

export async function serverFetch<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, { cache: "no-store" });
    if (!response.ok) return null;
    const envelope = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;
    if (!envelope?.success) return null;
    return envelope.data;
  } catch {
    return null;
  }
}

export async function serverFetchList<T>(
  path: string,
): Promise<{ items: T[]; meta: PaginationMeta | null }> {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, { cache: "no-store" });
    if (!response.ok) return { items: [], meta: null };
    const envelope = (await response.json().catch(() => null)) as ApiEnvelope<T[]> | null;
    if (!envelope?.success || !Array.isArray(envelope.data)) return { items: [], meta: null };
    return { items: envelope.data, meta: envelope.meta };
  } catch {
    return { items: [], meta: null };
  }
}

/** Server-side health check (kept from Phase 1). */
export async function getHealth(): Promise<HealthStatus | null> {
  return serverFetch<HealthStatus>("/health");
}
