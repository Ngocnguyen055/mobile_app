import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export const googleCallbackPath = "/integrations/google-calendar/callback";
export const googleReturnUrl = "studentplanner://calendar/google";
export const googleCalendarZone = "Asia/Ho_Chi_Minh";
const calendarScope = "https://www.googleapis.com/auth/calendar.app.created";
export const primaryCalendarScope = "https://www.googleapis.com/auth/calendar.events.owned.readonly";
export const primaryCalendarWriteScope = "https://www.googleapis.com/auth/calendar.events.owned";
export const googleTasksReadScope = "https://www.googleapis.com/auth/tasks.readonly";
const calendarApi = "https://www.googleapis.com/calendar/v3";
const tokenUrl = "https://oauth2.googleapis.com/token";

export type GoogleCalendarConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  tokenKey: Buffer;
};

export function readGoogleCalendarConfig(env = process.env): GoogleCalendarConfig | undefined {
  const {
    GOOGLE_CALENDAR_CLIENT_ID: clientId,
    GOOGLE_CALENDAR_CLIENT_SECRET: clientSecret,
    GOOGLE_CALENDAR_REDIRECT_URI: redirectUri,
    GOOGLE_CALENDAR_TOKEN_KEY: key,
  } = env;
  if (!clientId && !clientSecret && !redirectUri && !key) return;
  if (!clientId || !clientSecret || !redirectUri || !key)
    throw new Error("Set all four GOOGLE_CALENDAR_* settings");
  const callback = new URL(redirectUri);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(callback.hostname);
  if (
    (callback.protocol !== "https:" && !(loopback && callback.protocol === "http:")) ||
    callback.pathname !== googleCallbackPath ||
    callback.username || callback.password || callback.search || callback.hash
  )
    throw new Error(`GOOGLE_CALENDAR_REDIRECT_URI must point to ${googleCallbackPath}`);
  const tokenKey = Buffer.from(key, "base64");
  if (tokenKey.length !== 32) throw new Error("GOOGLE_CALENDAR_TOKEN_KEY must encode 32 bytes");
  return { clientId, clientSecret, redirectUri, tokenKey };
}

export const randomSecret = () => randomBytes(32).toString("base64url");
export const hashSecret = (value: string) =>
  createHash("sha256").update(value).digest("base64url");

export function seal(config: GoogleCalendarConfig, value: string, purpose: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", config.tokenKey, iv);
  cipher.setAAD(Buffer.from(purpose));
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

export function unseal(config: GoogleCalendarConfig, value: string, purpose: string) {
  const encoded = Buffer.from(value, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", config.tokenKey, encoded.subarray(0, 12));
  decipher.setAAD(Buffer.from(purpose));
  decipher.setAuthTag(encoded.subarray(12, 28));
  return Buffer.concat([decipher.update(encoded.subarray(28)), decipher.final()]).toString("utf8");
}

export function googleAuthorizationUrl(config: GoogleCalendarConfig, state: string, verifier: string, writePrimary = false, readTasks = false) {
  const scopes = ["openid", "email", calendarScope, writePrimary ? primaryCalendarWriteScope : primaryCalendarScope];
  if (readTasks) scopes.push(googleTasksReadScope);
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: scopes.join(" "),
    state,
    access_type: "offline",
    prompt: "consent select_account",
    code_challenge_method: "S256",
    code_challenge: hashSecret(verifier),
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export class GoogleCalendarError extends Error {
  constructor(readonly status: number, readonly reason: string = "") {
    super(`Google Calendar responded with HTTP ${status}`);
  }
}

export const googleStatus = (error: unknown, ...statuses: number[]) =>
  error instanceof GoogleCalendarError && statuses.includes(error.status);

async function googleRequest<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 204) return undefined as T;
  if (response.ok) return await response.json() as T;
  const data = await response.json().catch(() => null);
  const reason = typeof data?.error === "string" ? data.error : data?.error?.errors?.[0]?.reason;
  throw new GoogleCalendarError(response.status, reason);
}

type TokenResponse = { access_token: string; refresh_token?: string; scope?: string };

function requestToken(config: GoogleCalendarConfig, fields: Record<string, string>) {
  return googleRequest<TokenResponse>(tokenUrl, {
    method: "POST",
    body: new URLSearchParams({
      ...fields,
      client_id: config.clientId,
      client_secret: config.clientSecret,
    }),
  });
}

export async function exchangeCode(config: GoogleCalendarConfig, code: string, verifier: string) {
  const tokens = await requestToken(config, {
    grant_type: "authorization_code",
    code,
    code_verifier: verifier,
    redirect_uri: config.redirectUri,
  });
  if (!tokens.access_token || !tokens.refresh_token || !tokens.scope?.split(" ").includes(calendarScope))
    throw new GoogleCalendarError(403, "missing_permission");
  const user = await googleRequest<{ sub?: string; email?: string; email_verified?: boolean }>("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (!user.sub) throw new GoogleCalendarError(403, "missing_identity");
  const scopes = tokens.scope.split(" ");
  const primaryWritable = scopes.includes(primaryCalendarWriteScope);
  return {
    subject: user.sub,
    accountEmail: user.email_verified === true && typeof user.email === "string" ? user.email.trim() || null : null,
    refreshToken: tokens.refresh_token,
    primaryGranted: primaryWritable || scopes.includes(primaryCalendarScope),
    primaryWritable,
    tasksGranted: scopes.includes(googleTasksReadScope),
  };
}

export async function refreshAccess(config: GoogleCalendarConfig, refreshToken: string) {
  return requestToken(config, { grant_type: "refresh_token", refresh_token: refreshToken });
}

export function googleCalendarRequest<T>(token: string, method: string, path: string, body?: object, revision?: string) {
  return googleRequest<T>(`${calendarApi}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body && { "Content-Type": "application/json" }),
      ...(revision && { "If-Match": revision }),
    },
    body: body && JSON.stringify(body),
  });
}

export function googleTasksRequest<T>(token: string, path: string) {
  return googleRequest<T>(`https://tasks.googleapis.com/tasks/v1${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}
