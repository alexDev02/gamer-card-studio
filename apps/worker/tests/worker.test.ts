import { buildScoreUrl, deriveDeckSeed, drawDeck, orderStatusResponseSchema, preflight, type DeckSpec, type PlayerDeck } from "@gcs/deck-core";
import { PDFDocument } from "pdf-lib";
import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { worker } from "../src/index";
import { signToken, verifyToken, type Env } from "../src/http";

const baseUrl = "https://x.test";
function player(handle: string, variant: "solo" | "duo-second"): PlayerDeck {
  const editionSeed = "sd_0123456789abcdef";
  const deckSeed = deriveDeckSeed({ adapterId: "studio-a", playerRef: handle, editionSeed });
  return { handle, avatarSource: "house", avatarRef: "house-01", editionSeed, deckSeed,
    cards: drawDeck("studio-a", deckSeed, variant).cards.map((c) => ({ ...c, customPunchline: null, allowTranslation: false as const,
      qrTarget: buildScoreUrl({ baseUrl, adapterId: "studio-a", deckSeed, slot: c.slot, lang: "fr", variant }) })) };
}

function fakeEnv(): { env: Env; files: Map<string, Uint8Array> } {
  const kv = new Map<string, string>();
  const files = new Map<string, Uint8Array>();
  const STATE = { get: async (k: string, type?: string) => { const v = kv.get(k) ?? null; return v && type === "json" ? JSON.parse(v) : v; },
    put: async (k: string, v: string) => void kv.set(k, v) };
  const ORDERS = { put: async (k: string, v: Uint8Array) => void files.set(k, v), delete: async (k: string) => void files.delete(k),
    get: async (k: string) => (files.has(k) ? { body: files.get(k) } : null), head: async (k: string) => files.get(k) ?? null };
  const env = { STATE, ORDERS, PUBLIC_BASE_URL: baseUrl, STRIPE_SECRET_KEY: "sk_test_x", STRIPE_WEBHOOK_SECRET: "whsec_test",
    DOWNLOAD_SIGNING_KEY: "k".repeat(32), SEND_CONTRACT_CONFIRMATION: "false", MAIL_FROM: "" } as unknown as Env;
  return { env, files };
}

async function send(env: Env, id: string, type: string, object: object, secret = "whsec_test"): Promise<Response> {
  const payload = JSON.stringify({ id, object: "event", type, data: { object } });
  const header = await new Stripe("sk_test_x").webhooks.generateTestHeaderStringAsync({ payload, secret });
  return worker.fetch(new Request(`${baseUrl}/api/webhooks/stripe`, { method: "POST", body: payload, headers: { "Stripe-Signature": header } }), env);
}
const get = (env: Env, path: string): Promise<Response> => worker.fetch(new Request(baseUrl + path), env);

describe("jeton", () => {
  it("rejette un jeton expiré ou falsifié", async () => {
    const { env } = fakeEnv();
    const token = await signToken(env, "cs_a");
    expect(await verifyToken(env, token)).toBe("cs_a");
    await expect(verifyToken(env, token.replace("cs_a", "cs_b"))).rejects.toThrow();
    await expect(verifyToken(env, token, Date.now() + 2 * 86400_000)).rejects.toThrow();
  });
});

describe("commande", () => {
  it("paiement → PDF → téléchargement → remboursement → accès fermé", async () => {
    const { env, files } = fakeEnv();
    const spec: DeckSpec = { schemaVersion: "1.2.0", engineVersion: 1, adapterId: "studio-a", locale: "fr-FR",
      scope: { type: "edition", value: "v1" }, primary: player("Alex_FR", "solo"), duo: player("Lea_10", "duo-second") };
    const sha = preflight(spec, { baseUrl }).computedSpecSha256 ?? "";
    await env.STATE.put(`draft:${sha}`, JSON.stringify(spec));
    const session = { id: "cs_test_1", payment_status: "paid", payment_intent: "pi_1", customer_details: null,
      metadata: { draft_kv_key: `draft:${sha}`, deck_spec_sha256: sha, deck_seed: spec.primary.deckSeed, locale: "fr-FR" } };

    expect((await send(env, "evt_0", "checkout.session.completed", session, "whsec_bad")).status).toBe(400);
    expect(files.size).toBe(0);
    expect((await send(env, "evt_1", "checkout.session.completed", session)).status).toBe(200);
    const pdf = files.get("orders/cs_test_1/deck.pdf") ?? new Uint8Array();
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(8);

    const status = (await (await get(env, "/api/order-status?session_id=cs_test_1")).json()) as { status: string; download: { endpoint: string } };
    expect(status.status).toBe("ready");
    expect(orderStatusResponseSchema.safeParse(status).success).toBe(true);
    expect((await get(env, status.download.endpoint)).status).toBe(200);

    await send(env, "evt_2", "charge.refunded", { refunded: false, payment_intent: "pi_1" });
    expect((await get(env, status.download.endpoint)).status).toBe(200);
    await send(env, "evt_3", "charge.refunded", { refunded: true, payment_intent: "pi_1" });
    expect((await get(env, status.download.endpoint)).status).toBe(403);
    await send(env, "evt_4", "checkout.session.completed", session);
    expect(files.size).toBe(0);
  });

  it("PDF en échec : statut failed, événement non marqué traité", async () => {
    const { env } = fakeEnv();
    const session = { id: "cs_test_2", payment_status: "paid", metadata: { draft_kv_key: "draft:absent" } };
    expect((await send(env, "evt_f", "checkout.session.completed", session)).status).toBe(500);
    expect(await env.STATE.get("processed:evt_f")).toBeNull();
    const status = await (await get(env, "/api/order-status?session_id=cs_test_2")).json();
    expect(orderStatusResponseSchema.parse(status).status).toBe("failed");
  });
});
