import { buildPack, preflightPack } from "@gcs/deck-core/pack";
import { PDFDocument } from "pdf-lib";
import Stripe from "stripe";
import { expect, it } from "vitest";
import type { Env } from "../src/http";
import { worker } from "../src/index";

it("webhook pack → PDF prêt ; brouillon absent → échec détaillé", async () => {
  const kv = new Map<string, string>(), files = new Map<string, Uint8Array>();
  const env = { PUBLIC_BASE_URL: "https://x.test", STRIPE_SECRET_KEY: "sk_test_x", STRIPE_WEBHOOK_SECRET: "whsec_test", DOWNLOAD_SIGNING_KEY: "k".repeat(32),
    STATE: { get: async (k: string, t?: string) => { const v = kv.get(k) ?? null; return v && t === "json" ? JSON.parse(v) : v; }, put: async (k: string, v: string) => void kv.set(k, v) },
    ORDERS: { put: async (k: string, v: Uint8Array) => void files.set(k, v), get: async () => null, head: async (k: string) => files.get(k) ?? null } } as unknown as Env;
  const spec = buildPack({ username: "petitenzo3", seed: "sd_0123456789abcdef", tier: "full", season: "halloween", locale: "fr", inkMode: "eco",
    level: 1, answers: true, avatar: { source: "preset", themeId: "sport", modelId: "sport-1" } });
  const sha = preflightPack(spec).sha256 ?? "";
  kv.set(`draft:${sha}`, JSON.stringify(spec));
  const send = async (id: string, key: string): Promise<number> => {
    const payload = JSON.stringify({ id: `evt_${id}`, object: "event", type: "checkout.session.completed", data: { object: { id, payment_status: "paid",
      customer_details: null, metadata: { product: "pack", draft_kv_key: key, deck_spec_sha256: sha, deck_seed: spec.seed, locale: "fr-FR" } } } });
    const header = await new Stripe("sk_test_x").webhooks.generateTestHeaderStringAsync({ payload, secret: "whsec_test" });
    return (await worker.fetch(new Request("https://x.test/api/webhooks/stripe", { method: "POST", body: payload, headers: { "Stripe-Signature": header } }), env)).status;
  };
  expect(await send("cs_ok", `draft:${sha}`)).toBe(200);
  expect((await PDFDocument.load(files.get("orders/cs_ok/deck.pdf") as Uint8Array)).getPageCount()).toBe(spec.pages.length);
  expect(await send("cs_ko", "draft:absent")).toBe(500);
  const status = await (await worker.fetch(new Request("https://x.test/api/order-status?session_id=cs_ko"), env)).json();
  expect(status).toMatchObject({ status: "failed", stage: "draft", errorCode: "DRAFT_MISSING_OR_ALTERED" });
});
