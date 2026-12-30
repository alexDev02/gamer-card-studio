/** Seul module qui appelle Roblox. Toute erreur renvoie null : l'appelant garde l'avatar maison. */
import type { Signals } from "@gcs/deck-core";

const TIMEOUT_MS = 2500;
const MAX_BYTES = 1_000_000;
export interface RobloxResult { readonly png: Uint8Array; readonly bust: Uint8Array | null; readonly view: View; readonly signals: Signals }
type View = "avatar" | "avatar-bust" | "avatar-headshot";
export const sanitizePseudo = (raw: unknown): string | null =>
  typeof raw === "string" && /^[A-Za-z0-9_]{3,20}$/.test(raw.trim()) ? raw.trim() : null;

async function call(url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`upstream_${res.status}`);
  return res;
}
const getJson = async <T>(url: string, init?: RequestInit): Promise<T> => (await call(url, init)).json() as Promise<T>;

async function readImage(res: Response): Promise<Uint8Array> {
  const type = res.headers.get("Content-Type")?.split(";")[0]?.trim();
  if (type !== "image/png" && type !== "image/webp") throw new Error("mime");
  const reader = res.body?.getReader();
  if (!reader) throw new Error("empty");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BYTES) { await reader.cancel(); throw new Error("too_large"); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  chunks.reduce((at, c) => (bytes.set(c, at), at + c.length), 0);
  // Le PDF n'embarque pas le WebP : on exige la signature PNG.
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50) throw new Error("not_png");
  return bytes;
}

async function fetchView(view: View, id: number): Promise<Uint8Array> {
  const size = view === "avatar-bust" ? "420x420" : "720x720";
  const url = `https://thumbnails.roblox.com/v1/users/${view}?userIds=${id}&size=${size}&format=Png&isCircular=false`;
  for (let attempt = 0; attempt <= (view === "avatar" ? 5 : 2); attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 600));
    const thumb = (await getJson<{ data?: { state?: string; imageUrl?: string }[] }>(url)).data?.[0];
    if (thumb?.state === "Pending") continue;
    if (thumb?.state !== "Completed" || !thumb.imageUrl) throw new Error(`state_${thumb?.state ?? "missing"}`);
    const image = new URL(thumb.imageUrl);
    if (image.protocol !== "https:" || !image.hostname.endsWith(".rbxcdn.com")) throw new Error("host");
    const res = await call(image.href, { redirect: "manual" });
    if (res.status >= 300 && res.status < 400) throw new Error("redirect");
    return readImage(res);
  }
  throw new Error("still_pending");
}

export async function fetchRobloxAvatar(pseudo: unknown, opts: { badges: boolean; now?: number }): Promise<RobloxResult | null> {
  const name = sanitizePseudo(pseudo);
  if (!name) return null;
  try {
    const found = await getJson<{ data?: { id?: number }[] }>("https://users.roblox.com/v1/usernames/users", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usernames: [name], excludeBannedUsers: true }),
    });
    const id = found.data?.[0]?.id;
    if (!Number.isSafeInteger(id)) return null;

    const profile = await getJson<{ created?: string }>(`https://users.roblox.com/v1/users/${id}`).catch(() => null);
    const created = Date.parse(profile?.created ?? "");
    const accountAgeYears = Number.isFinite(created) ? Math.floor(((opts.now ?? Date.now()) - created) / 31_557_600_000) : 0;
    let badgesCount = 0;
    if (opts.badges) {
      const badges = await getJson<{ data?: unknown[] }>(`https://badges.roblox.com/v1/users/${id}/badges?limit=10`).catch(() => null);
      badgesCount = badges?.data?.length ?? 0;
    }
    const attempt = (view: View): Promise<Uint8Array | null> => fetchView(view, id as number).catch((error: unknown) => {
      console.warn("avatar_view_failed", view, error instanceof Error ? error.message : "unknown");
      return null;
    });
    const full = await attempt("avatar");
    const bust = await attempt("avatar-bust");
    // Le portrait n'est utilisé que si la vue en pied et le buste échouent tous les deux.
    const png = full ?? bust ?? (await attempt("avatar-headshot"));
    if (!png) return null;
    const view: View = full ? "avatar" : bust ? "avatar-bust" : "avatar-headshot";
    console.log("avatar_view_used", view);
    return { png, bust, view, signals: { accountAgeYears, badgesCount } };
  } catch (error) {
    console.warn("avatar_fallback", error instanceof Error ? error.message : "unknown");
    return null;
  }
}
