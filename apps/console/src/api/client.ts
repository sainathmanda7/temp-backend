import type { ApiErrorBody } from "@myntup/api-types";

const BASE_URL = `${(import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "")}/api/v1`;

export class ApiError extends Error {
  readonly status: number;
  readonly body: ApiErrorBody["error"] | null;

  constructor(status: number, body: ApiErrorBody["error"] | null, message?: string) {
    super(message ?? body?.message ?? `Request failed with status ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }

  get code() {
    return this.body?.code ?? (this.status === 0 ? "network" : "internal");
  }
}

type Query = Record<string, string | number | boolean | undefined | null>;

/** Use for every dynamic path segment: `path\`/orders/${id}\``. */
export function path(strings: TemplateStringsArray, ...values: (string | number)[]) {
  return strings.reduce((out, s, i) => out + s + (i < values.length ? encodeURIComponent(String(values[i])) : ""), "");
}

function buildUrl(p: string, query?: Query) {
  const url = new URL(BASE_URL + p, window.location.origin);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  return url.toString();
}

/**
 * The tenant the console currently shows. Sent with every request so the
 * server can refuse (409 tenant_changed) if another tab switched brands.
 */
let currentTenantId: string | null = null;
export function setTenant(id: string | null) {
  currentTenantId = id;
}

/**
 * The only place the console talks HTTP. The session cookie identifies the
 * person; the server works out the tenant and its permissions. Pages never
 * pass tenant IDs or tokens around.
 */
export async function api<T>(
  p: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
    query?: Query;
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (currentTenantId) headers["X-Myntup-Tenant"] = currentTenantId;

  let response: Response;
  try {
    response = await fetch(buildUrl(p, options.query), {
      method: options.method ?? "GET",
      credentials: "include",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, null, "Can’t reach myntup. Check your internet connection and try again.");
  }

  if (!response.ok) {
    let body: ApiErrorBody | null = null;
    try {
      body = (await response.json()) as ApiErrorBody;
    } catch {
      body = null;
    }
    throw new ApiError(response.status, body?.error ?? null);
  }

  if (response.status === 204) return undefined as T;
  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError(response.status, null, "The server sent a response we couldn’t read.");
  }
}

export function isApiError(error: unknown, code?: string): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}
