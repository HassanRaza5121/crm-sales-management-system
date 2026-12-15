export interface Account {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "REP";
  active: boolean;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

interface ApiOptions {
  token?: string;
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: object;
  signal?: AbortSignal;
}

const base = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001"
).replace(/\/$/, "");

export async function api<T>(
  path: string,
  options: ApiOptions = {},
): Promise<T> {
  const headers = new Headers({ Accept: "application/json" });
  if (options.token) headers.set("Authorization", `Bearer ${options.token}`);
  if (options.body) headers.set("Content-Type", "application/json");
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method: options.method ?? "GET",
      body: options.body ? JSON.stringify(options.body) : undefined,
      headers,
      cache: "no-store",
      signal: options.signal,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError(
      "The CRM API is unavailable. Check your connection and try again.",
      0,
    );
  }
  if (!response.ok) {
    if (response.status === 401 && options.token)
      window.dispatchEvent(new Event("crm:expired"));
    const payload = (await response.json().catch(() => ({}))) as {
      message?: string | string[];
    };
    const message = Array.isArray(payload.message)
      ? payload.message.join(". ")
      : payload.message;
    throw new ApiError(
      message || "The request could not be completed.",
      response.status,
    );
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}
