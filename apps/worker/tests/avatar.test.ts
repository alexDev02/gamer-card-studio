import { afterEach, describe, expect, it, vi } from "vitest";
import { avatarPreview } from "../src/avatar";
import type { Env } from "../src/http";
import { fetchRobloxAvatar } from "../src/roblox-avatar";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
function mock(o: { pending?: number; status?: number; type?: string; size?: number } = {}) {
  let pending = o.pending ?? 0;
  const spy = vi.fn(async (input: string) => {
    if (o.status) return new Response("", { status: o.status });
    if (input.includes("usernames")) return Response.json({ data: [{ id: 1 }] });
    if (input.endsWith("/v1/users/1")) return Response.json({ created: "2010-01-01T00:00:00Z" });
    if (input.includes("badges")) return Response.json({ data: Array(10).fill({}) });
    if (input.includes("thumbnails.roblox.com")) return Response.json({ data: [pending-- > 0 ? { state: "Pending" } : { state: "Completed", imageUrl: "https://t1.rbxcdn.com/a" }] });
    return new Response(o.size ? new Uint8Array(o.size).fill(0x89) : PNG, { headers: { "Content-Type": o.type ?? "image/png" } });
  });
  vi.stubGlobal("fetch", spy);
  return spy;
}
afterEach(() => vi.unstubAllGlobals());

describe("module avatar", () => {
  it("nominal, avec 2 attentes et badges", async () => {
    mock({ pending: 2 });
    const r = await fetchRobloxAvatar("Alex_1", { badges: true });
    expect(r?.signals.badgesCount).toBe(10);
    expect(r?.png).toEqual(PNG);
  });
  it("vue en pied indisponible : reprend le portrait", async () => {
    const spy = mock();
    const normal = spy.getMockImplementation() as (u: string) => Promise<Response>;
    spy.mockImplementation(async (u: string) => u.includes("/users/avatar?") || u.includes("/users/avatar-bust?") ? Response.json({ data: [{ state: "Blocked" }] }) : normal(u));
    expect((await fetchRobloxAvatar("Alex_1", { badges: false }))?.png).toEqual(PNG);
  });
  it("priorité à la vue en pied, buste en complément", async () => {
    mock();
    const r = await fetchRobloxAvatar("Alex_1", { badges: false });
    expect(r?.view).toBe("avatar");
    expect(r?.bust).toEqual(PNG);
  });
  it.each([{ status: 404 }, { status: 429 }, { status: 503 }, { pending: 40 }, { type: "text/html" }, { size: 1_000_001 }])(
    "repli sur %o", async (o) => { mock(o); expect(await fetchRobloxAvatar("Alex_1", { badges: false })).toBeNull(); }, 20000);
  it("drapeau faux ou production : zéro appel", async () => {
    const spy = mock();
    const STATE = { get: async () => null, put: async () => undefined };
    for (const flags of [{ ROBLOX_AVATAR_ENABLED: "false", APP_ENV: "staging" }, { ROBLOX_AVATAR_ENABLED: "true", APP_ENV: "prod" }]) {
      const env = { ...flags, STATE, DOWNLOAD_SIGNING_KEY: "k".repeat(32) } as unknown as Env;
      const res = await avatarPreview(new Request("https://x/api/avatar-preview", { method: "POST", body: "{}" }), env);
      expect(await res.json()).toEqual({ found: false });
    }
    expect(spy).not.toHaveBeenCalled();
  });
  it("sans certification : erreur 400, zéro appel", async () => {
    const spy = mock();
    const env = { ROBLOX_AVATAR_ENABLED: "true", APP_ENV: "staging", DOWNLOAD_SIGNING_KEY: "k".repeat(32),
      STATE: { get: async () => null, put: async () => undefined } } as unknown as Env;
    await expect(avatarPreview(new Request("https://x/", { method: "POST", body: "{}" }), env)).rejects.toMatchObject({ status: 400 });
    expect(spy).not.toHaveBeenCalled();
  });
});
