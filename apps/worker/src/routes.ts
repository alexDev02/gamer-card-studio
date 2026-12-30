import { preflight } from "@gcs/deck-core";
import type Stripe from "stripe";
import { avatarEnabled, requireRights, verifyProof } from "./avatar";
import { preparePack } from "./pack";
import { ApiError, checkTurnstile, DAY, DRAFT_TTL, json, rateLimit, readJson, RETENTION_DAYS, verifyToken, type Env } from "./http";
import { avatarKey, download, fulfil, getState, isRefunded, pdfKey, resend, stripeClient } from "./orders";
import { isPrintable } from "./pdf";

const SESSION = /^cs_[A-Za-z0-9_]{1,200}$/;
const PRICES = { solo: 890, duo: 1490 } as const;

export async function checkout(req: Request, env: Env): Promise<Response> {
  await rateLimit(req, env, "checkout", 10);
  const body = await readJson(req);
  await checkTurnstile(body["turnstileToken"], env);
  if (body["withdrawalWaiver"] !== true) throw new ApiError(422, "WAIVER_REQUIRED", "Accord de renonciation requis");
  const raw = body["spec"];
  if (raw !== null && typeof raw === "object" && "packId" in raw) return packSession(env, body);

  const result = preflight(body["spec"], { baseUrl: env.PUBLIC_BASE_URL });
  if (!result.passed || !result.computedSpecSha256) {
    throw new ApiError(422, "PREFLIGHT_FAILED", "Deck refusé", result.errors.map((e) => ({ path: e.field, reason: e.code })));
  }
  const spec = body["spec"] as Parameters<typeof isDuo>[0];
  const players = [spec.primary, ...(spec.duo ? [spec.duo] : [])];
  const certified = avatarEnabled(env) && players.some((p) => p.avatarSource === "roblox");
  if (certified) requireRights(env, body);
  const proofs = (body["proofs"] ?? []) as unknown[];
  const avatarKeys = await Promise.all(players.map((p, i) => verifyProof(env, p, proofs[i])));
  const texts = [spec.primary, spec.duo].flatMap((d) => (d ? [d.handle, ...d.cards.map((c) => c.customPunchline ?? "")] : []));
  if (!(await isPrintable(texts.join(" ")))) {
    throw new ApiError(422, "PREFLIGHT_FAILED", "Caractères non imprimables (emoji ou alphabet non latin)");
  }
  const optin = body["emailOptIn"] === true;
  const email = body["parentEmail"];
  if (optin && (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new ApiError(422, "PREFLIGHT_FAILED", "E-mail invalide");
  }
  const sha = result.computedSpecSha256;
  const draftKey = `draft:${sha}`;
  await env.STATE.put(draftKey, JSON.stringify(spec), { expirationTtl: DRAFT_TTL });

  const duo = isDuo(spec);
  const lang = spec.locale === "en-US" ? "en" : "fr";
  const session = await stripeClient(env).checkout.sessions.create({
    mode: "payment",
    managed_payments: { enabled: false },
    line_items: [{ quantity: 1, price_data: { currency: "eur", unit_amount: duo ? PRICES.duo : PRICES.solo,
      product_data: { name: duo ? "Kids Play Pack Duo PDF" : "Kids Play Pack PDF" } } }],
    success_url: `${env.PUBLIC_BASE_URL}/merci?session_id={CHECKOUT_SESSION_ID}&lang=${lang}`,
    cancel_url: `${env.PUBLIC_BASE_URL}/decks/studio-a?lang=${lang}`,
    ...(optin ? { customer_email: email as string } : {}),
    metadata: {
      game_mode: spec.gameMode, bonus: String(spec.primary.bonus),
      ...(certified ? { rights_certified_at: new Date().toISOString(), rights_text_version: env.ROBLOX_RIGHTS_TEXT_VERSION ?? "" } : {}),
      ...Object.fromEntries(avatarKeys.flatMap((k, i) => (k ? [[`avatar_${i}`, k]] : []))),
      offer_tier: "v1_pdf", adapter_id: spec.adapterId, locale: spec.locale, duo: String(duo),
      deck_seed: spec.primary.deckSeed, deck_spec_sha256: sha, draft_kv_key: draftKey,
      parent_email_optin: String(optin), withdrawal_waiver: "true", waiver_at: new Date().toISOString(),
    },
  });
  return json({ url: session.url });
}
const isDuo = (spec: import("@gcs/deck-core").DeckSpec): boolean => spec.duo !== null;

async function packSession(env: Env, body: Record<string, unknown>): Promise<Response> {
  const optin = body["emailOptIn"] === true;
  const email = body["parentEmail"];
  if (optin && (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new ApiError(422, "PREFLIGHT_FAILED", "E-mail invalide");
  }
  const pack = await preparePack(env, body);
  const lang = pack.spec.locale;
  const session = await stripeClient(env).checkout.sessions.create({
    mode: "payment",
    managed_payments: { enabled: false },
    line_items: [{ quantity: 1, price_data: { currency: "eur", unit_amount: pack.amount, product_data: { name: pack.name } } }],
    success_url: `${env.PUBLIC_BASE_URL}/merci?session_id={CHECKOUT_SESSION_ID}&lang=${lang}`,
    cancel_url: `${env.PUBLIC_BASE_URL}/decks/studio-a?lang=${lang}`,
    ...(optin ? { customer_email: email as string } : {}),
    metadata: { ...pack.metadata, parent_email_optin: String(optin), withdrawal_waiver: "true", waiver_at: new Date().toISOString() },
  } as Stripe.Checkout.SessionCreateParams);
  return json({ url: session.url });
}

/** Réessai maîtrisé : vérifie le paiement chez Stripe et ne régénère que si le PDF manque. */
export async function retryOrder(req: Request, env: Env): Promise<Response> {
  await rateLimit(req, env, "retry", 3);
  const id = (await readJson(req))["sessionId"];
  if (typeof id !== "string" || !SESSION.test(id)) throw new ApiError(400, "BAD_REQUEST", "Référence invalide");
  await resend(env, id);
  const state = await getState(env, id);
  // PDF déjà présent mais état resté en cours : on le remet à « prêt ».
  if (state && state.status !== "ready" && (await env.ORDERS.head(pdfKey(id)))) {
    await env.STATE.put(`state:${id}`, JSON.stringify({ ...state, status: "ready" }), { expirationTtl: RETENTION_DAYS * DAY });
  }
  return json({ ok: true });
}

async function revoke(env: Env, paymentIntent: unknown): Promise<void> {
  if (typeof paymentIntent !== "string") return;
  let id = await env.STATE.get(`pi:${paymentIntent}`);
  id ??= (await stripeClient(env).checkout.sessions.list({ payment_intent: paymentIntent, limit: 1 })).data[0]?.id ?? null;
  if (!id) return;
  await env.STATE.put(`refunded:${id}`, "1", { expirationTtl: 400 * DAY });
  await env.ORDERS.delete([pdfKey(id), avatarKey(id, 0), avatarKey(id, 1)]);
}

export async function webhook(req: Request, env: Env): Promise<Response> {
  let event: Stripe.Event;
  try {
    event = await stripeClient(env).webhooks.constructEventAsync(
      await req.text(), req.headers.get("Stripe-Signature") ?? "", env.STRIPE_WEBHOOK_SECRET);
  } catch {
    throw new ApiError(400, "INVALID_SIGNATURE", "Signature invalide");
  }
  const done = `processed:${event.id}`;
  if (await env.STATE.get(done)) return json({ received: true });

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      if (event.data.object.payment_status === "paid") await fulfil(env, event.data.object);
      break;
    case "charge.refunded":
      // `refunded` n'est vrai que pour un remboursement total.
      if (event.data.object.refunded) await revoke(env, event.data.object.payment_intent);
      break;
    case "charge.dispute.created":
      await revoke(env, event.data.object.payment_intent);
      break;
  }
  await env.STATE.put(done, "1", { expirationTtl: RETENTION_DAYS * DAY });
  return json({ received: true });
}

export async function orderStatus(req: Request, env: Env): Promise<Response> {
  await rateLimit(req, env, "status", 120);
  const id = new URL(req.url).searchParams.get("session_id") ?? "";
  if (!SESSION.test(id)) throw new ApiError(400, "BAD_REQUEST", "Référence invalide");
  const state = await getState(env, id);
  if (!state) {
    const session = await stripeClient(env).checkout.sessions.retrieve(id);
    if (session.payment_status !== "paid") throw new ApiError(403, "ORDER_NOT_PAID", "Commande non payée");
    if (Date.now() / 1000 - session.created > RETENTION_DAYS * DAY) {
      throw new ApiError(410, "ORDER_EXPIRED", "Délai de conservation dépassé");
    }
    return json({ sessionId: id, seed: session.metadata?.["deck_seed"] ?? "", offerTier: "v1_pdf",
      locale: session.metadata?.["locale"] === "en-US" ? "en-US" : "fr-FR",
      stage: "waiting_webhook", status: (await isRefunded(env, id)) ? "refunded" : "processing" });
  }
  const base = { sessionId: id, seed: state.seed, locale: state.locale, offerTier: "v1_pdf" };
  if (await isRefunded(env, id)) return json({ ...base, status: "refunded" });
  if (state.status !== "ready") {
    return json({ ...base, status: state.status, ...(state.stage ? { stage: state.stage } : {}),
      ...(state.failedPage ? { failedPage: state.failedPage } : {}), ...(state.errorCode ? { errorCode: state.errorCode } : {}) });
  }
  const lang = state.locale.slice(0, 2);
  return json({ ...base, status: "ready", download: await download(env, id), emailOptInSent: state.emailSent,
    shareUrl: state.product === "pack" ? `${env.PUBLIC_BASE_URL}/` : `${env.PUBLIC_BASE_URL}/score?v=2&a=studio-a&s=${state.seed}&c=5&m=${state.mode}&b=${state.bonus}&lang=${lang}` });
}

export async function downloadPdf(req: Request, env: Env): Promise<Response> {
  await rateLimit(req, env, "download", 30);
  const id = await verifyToken(env, new URL(req.url).searchParams.get("token") ?? "");
  if (await isRefunded(env, id)) throw new ApiError(403, "ORDER_REFUNDED", "Accès révoqué");
  const file = await env.ORDERS.get(pdfKey(id));
  if (!file) throw new ApiError(404, "NOT_FOUND", "Fichier indisponible");
  return new Response(file.body, { headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store",
    "Content-Disposition": 'attachment; filename="kids-play-pack.pdf"', "Referrer-Policy": "no-referrer" } });
}

export async function resendLink(req: Request, env: Env): Promise<Response> {
  await rateLimit(req, env, "resend", 5);
  const body = await readJson(req);
  await checkTurnstile(body["turnstileToken"], env);
  const id = body["sessionId"];
  if (typeof id !== "string" || !SESSION.test(id)) throw new ApiError(400, "BAD_REQUEST", "Référence invalide");
  await resend(env, id);
  return json({ status: "ready", regeneratedFromMetadata: true, download: await download(env, id) });
}
