import { fetch as expoFetch } from "expo/fetch";
import * as SecureStore from "expo-secure-store";
import { classroomOrigin } from "../../../shared/onlineApi.ts";
export const needsSetup = process.env.EXPO_PUBLIC_DAYMATE_SETUP === "1";
export let API_URL = needsSetup ? "" : process.env.EXPO_PUBLIC_API_URL || "http://10.0.2.2:4000";
export function bindClassroom(origin: string) {
  if (!needsSetup || API_URL || classroomOrigin(origin) !== origin) throw new Error("Invalid server");
  API_URL = origin;
}
function tokenKey() {
  return API_URL.startsWith("https://") ? "api-token." + new URL(API_URL).hostname : "api-token";
}
let token = "";
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly path: string,
    public readonly code?: string,
  ) {
    super(message);
  }
}
export async function restoreToken() {
  token = (await SecureStore.getItemAsync(tokenKey())) || "";
  return token;
}
export async function setToken(value: string) {
  token = value;
  if (value) await SecureStore.setItemAsync(tokenKey(), value);
  else await SecureStore.deleteItemAsync(tokenKey());
}
export function getToken() {
  return token;
}
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body != null && !(init.body instanceof FormData) && !headers.has("Content-Type"))
    headers.set("Content-Type", "application/json");
  if (token && !headers.has("Authorization"))
    headers.set("Authorization", `Bearer ${token}`);

  try {
    // React Native's XHR-based fetch can throw outside the request promise on an invalid status.
    const response = await expoFetch(`${API_URL}${path}`, {
      ...init,
      body: init.body ?? undefined,
      signal: init.signal ?? undefined,
      headers,
    });
    return await readApiResponse<T>(path, response);
  } catch (error) {
    if (init.signal?.aborted) {
      throw Object.assign(new Error("Aborted", { cause: error }), { name: "AbortError" });
    }
    if (error instanceof ApiError || error instanceof SyntaxError) throw error;
    throw new TypeError("Network request failed", { cause: error });
  }
}

export async function readApiResponse<T>(
  path: string,
  response: Pick<Response, "headers" | "json" | "text" | "ok" | "status">,
): Promise<T> {
  // A failed native connection has no HTTP status.
  if (response.status === 0) throw new TypeError("Network request failed");
  const type = response.headers.get("content-type") || "";
  const result = type.includes("json")
    ? await response.json()
    : await response.text();
  if (!response.ok)
    throw new ApiError(
      typeof result?.error === "string"
        ? result.error
        : `HTTP ${response.status}: ${JSON.stringify(result)}`,
      response.status,
      path,
      typeof result?.code === "string" ? result.code : undefined,
    );
  return result as T;
}
export function json(method: string, data?: unknown): RequestInit {
  // Android's native transport may substitute a NUL byte for an absent POST body.
  const payload = data === undefined && /^(POST|PUT|PATCH)$/i.test(method) ? {} : data;
  return { method, body: JSON.stringify(payload) };
}
