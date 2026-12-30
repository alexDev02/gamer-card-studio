import { sha256Hex } from "@gcs/deck-core";

export interface Env {
  ORDERS: R2Bucket;
  STATE: KVNamespace;
  APP_ENV: string;
  PUBLIC_BASE_URL: string;
  MAIL_FROM: string;
  SEND_CONTRACT_CONFIRMATION: string;
  STRIPE_SECRET_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;
  TURNSTILE_SECRET_KEY: string;
  DOWNLOAD_SIGNING_KEY: string;
  MAIL_API_KEY?: string;
  PRICE_STARTER_CENTS?: string;
  PRICE_FULL_CENTS?: string;
  PRICE_SEASONAL_CENTS?: string;
  ROBLOX_AVATAR_ENABLED?: string;
  ROBLOX_SIGNALS_BADGES_ENABLED?: string;
  ROBLOX_RIGHTS_TEXT_VERSION?: string;
}

export const DAY = 86400;
export const RETENTION_DAYS = 30;
export const DRAFT_TTL = 31 * DAY;
export const TOKEN_TTL = DAY;

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string,
    readonly fields: readonly { path: string; reason: string }[] = []) { super(message); }
}

export const json = (body: unknown, status = 200): Response =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > 50_000) throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Requête trop volumineuse");
  try {
    const body: unknown = JSON.parse(text);
    if (body !== null && typeof body === "object") return body as Record<string, unknown>;
  } catch { /* erreur typée ci-dessous */ }
  throw new ApiError(400, "BAD_REQUEST", "JSON invalide");
}

/** Approximatif : KV n'est pas atomique. L'IP n'est jamais stockée en clair. */
export async function rateLimit(req: Request, env: Env, route: string, max: number): Promise<void> {
  const ip = req.headers.get("CF-Connecting-IP") ?? "local";
  const window = Math.floor(Date.now() / 600_000);
  const key = `rl:${sha256Hex(env.DOWNLOAD_SIGNING_KEY + ip)}:${route}:${window}`;
  const count = Number(await env.STATE.get(key)) + 1;
  if (count > max) throw new ApiError(429, "RATE_LIMITED", "Trop de demandes");
  try { await env.STATE.put(key, String(count), { expirationTtl: 1200 }); }
  catch { console.warn("rate_limit_write_skipped"); }
}

export async function checkTurnstile(token: unknown, env: Env): Promise<void> {
  const fail = new ApiError(403, "TURNSTILE_FAILED", "Vérification anti-robot refusée");
  if (typeof token !== "string" || !token) throw fail;
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST", body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token }),
  });
  const data = (await res.json()) as { success?: boolean };
  if (data.success !== true) throw fail;
}

const hmacKey = (env: Env): Promise<CryptoKey> => {
  if (env.DOWNLOAD_SIGNING_KEY.length < 32) throw new Error("DOWNLOAD_SIGNING_KEY trop courte");
  return crypto.subtle.importKey("raw", new TextEncoder().encode(env.DOWNLOAD_SIGNING_KEY),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
};

export async function sign(env: Env, data: string): Promise<string> {
  const mac = await crypto.subtle.sign("HMAC", await hmacKey(env), new TextEncoder().encode(data));
  return Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function signToken(env: Env, sessionId: string, now = Date.now()): Promise<string> {
  const data = `${sessionId}.${Math.floor(now / 1000) + TOKEN_TTL}`;
  const mac = await crypto.subtle.sign("HMAC", await hmacKey(env), new TextEncoder().encode(data));
  return `${data}.${Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export async function verifyToken(env: Env, token: string, now = Date.now()): Promise<string> {
  const [, sessionId, exp, hex] = /^(cs_[A-Za-z0-9_]+)\.(\d+)\.([0-9a-f]{64})$/.exec(token) ?? [];
  const bad = new ApiError(401, "TOKEN_EXPIRED_OR_INVALID", "Lien expiré ou invalide");
  if (!sessionId || !exp || !hex || Number(exp) * 1000 < now) throw bad;
  const mac = Uint8Array.from(hex.match(/../g) ?? [], (b) => Number.parseInt(b, 16));
  const ok = await crypto.subtle.verify("HMAC", await hmacKey(env), mac, new TextEncoder().encode(`${sessionId}.${exp}`));
  if (!ok) throw bad;
  return sessionId;
}
