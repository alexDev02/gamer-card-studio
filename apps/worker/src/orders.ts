import { deckSpecSchema, preflight } from "@gcs/deck-core";
import Stripe from "stripe";
import { ApiError, DAY, DRAFT_TTL, RETENTION_DAYS, signToken, TOKEN_TTL, type Env } from "./http";
import pdfEn from "./locales/pdf.en.json";
import pdfFr from "./locales/pdf.fr.json";
import { bustKeyOf } from "./avatar";
import { PackRenderError } from "@gcs/deck-core/pack";
import { renderPackDraft } from "./pack";
import { buildPdf } from "./pdf";

export const stripeClient = (env: Env): Stripe => new Stripe(env.STRIPE_SECRET_KEY, { httpClient: Stripe.createFetchHttpClient() });
export const pdfKey = (sessionId: string): string => `orders/${sessionId}/deck.pdf`;
const KEEP = RETENTION_DAYS * DAY;

export const avatarKey = (id: string, i: number): string => `staging/avatars/${id}${i ? "-2" : ""}.png`;

export type State = "processing" | "ready" | "failed";
export interface OrderState { status: State; seed: string; locale: "fr-FR" | "en-US"; emailSent: boolean; mode: string; bonus: string;
  product?: string; updatedAt?: number; stage?: string; failedPage?: number; errorCode?: string }

export const isRefunded = async (env: Env, id: string): Promise<boolean> => (await env.STATE.get(`refunded:${id}`)) !== null;
export const getState = (env: Env, id: string): Promise<OrderState | null> => env.STATE.get<OrderState>(`state:${id}`, "json");
const setState = (env: Env, id: string, s: OrderState): Promise<void> =>
  env.STATE.put(`state:${id}`, JSON.stringify({ ...s, updatedAt: Date.now() }), { expirationTtl: KEEP });

async function sendMail(env: Env, to: string, subject: string, text: string, idempotency: string): Promise<boolean> {
  if (!env.MAIL_API_KEY || !env.MAIL_FROM) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.MAIL_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": idempotency },
    body: JSON.stringify({ from: env.MAIL_FROM, to, subject, text }),
  });
  if (!res.ok) console.warn("mail_failed", res.status);
  return res.ok;
}

/** Génère le PDF depuis le brouillon figé. Une exception fait rejouer le webhook par Stripe. */
export async function fulfil(env: Env, session: Stripe.Checkout.Session): Promise<void> {
  const id = session.id;
  const meta = session.metadata ?? {};
  if (typeof session.payment_intent === "string") await env.STATE.put(`pi:${session.payment_intent}`, id, { expirationTtl: 400 * DAY });
  if (await isRefunded(env, id)) return;
  const state: OrderState = {
    status: "processing", seed: meta["deck_seed"] ?? "", locale: meta["locale"] === "en-US" ? "en-US" : "fr-FR", emailSent: false,
    mode: meta["game_mode"] ?? "balanced", bonus: meta["bonus"] ?? "0",
  };
  if (meta["product"] === "pack") state.product = "pack";
  await setState(env, id, state);
  let stage = "draft";
  try {
    const raw = await env.STATE.get(meta["draft_kv_key"] ?? "", "json");
    stage = "avatar_copy";
    // Copie le brouillon sous l'identifiant de commande ; absent ou illisible = avatar maison.
    const photos = await Promise.all([0, 1].map(async (i) => {
      const source = meta[`avatar_${i}`];
      const file = source ? await env.ORDERS.get(source) : null;
      if (!file) return null;
      const bytes = new Uint8Array(await new Response(file.body).arrayBuffer());
      await env.ORDERS.put(avatarKey(id, i), bytes, { httpMetadata: { contentType: "image/png" } });
      return bytes;
    }));
    stage = "render";
    let pdf: Uint8Array;
    if (state.product === "pack") {
      const bustFile = meta["avatar_0"] ? await env.ORDERS.get(bustKeyOf(meta["avatar_0"])) : null;
      const bust = bustFile ? new Uint8Array(await new Response(bustFile.body).arrayBuffer()) : null;
      pdf = await renderPackDraft(env, raw, meta["deck_spec_sha256"], photos[0] ?? null, bust);
    } else {
      const draft = deckSpecSchema.safeParse(raw);
      if (!draft.success || preflight(draft.data, { baseUrl: env.PUBLIC_BASE_URL }).computedSpecSha256 !== meta["deck_spec_sha256"]) {
        throw new PackRenderError("draft", null, "DRAFT_MISSING_OR_ALTERED");
      }
      pdf = await buildPdf(draft.data, env.PUBLIC_BASE_URL, photos);
    }
    stage = "r2_put";
    await env.ORDERS.put(pdfKey(id), pdf, { httpMetadata: { contentType: "application/pdf" } });
  } catch (error) {
    const detail = error instanceof PackRenderError
      ? { stage: error.stage, ...(error.failedPage === null ? {} : { failedPage: error.failedPage }), errorCode: error.errorCode }
      : { stage, errorCode: "INTERNAL" };
    // Aucune donnée personnelle : étape, page, code et référence de commande.
    console.error("fulfil_failed", JSON.stringify({ order: id, ...detail }));
    await setState(env, id, { ...state, ...detail, status: "failed" });
    throw error;
  }
  const to = session.customer_details?.email;
  const txt = state.locale === "en-US" ? pdfEn : pdfFr;
  const link = `${env.PUBLIC_BASE_URL}/merci?session_id=${id}&lang=${state.locale.slice(0, 2)}`;
  if (to && meta["parent_email_optin"] === "true") {
    state.emailSent = await sendMail(env, to, txt.mailSubject, `${txt.mailBody}\n${link}`, `link-${id}`);
  }
  await setState(env, id, { ...state, status: "ready" });
  // Transactionnel, indépendant de l'opt-in. Un échec rejoue le webhook sans bloquer le téléchargement.
  if (to && env.SEND_CONTRACT_CONFIRMATION === "true"
    && !(await sendMail(env, to, txt.confirmSubject, `${txt.confirmBody}\n${id}\n${meta["waiver_at"] ?? ""}`, `confirm-${id}`))) {
    throw new Error("contract_confirmation_failed");
  }
}

export const download = async (env: Env, id: string): Promise<{ endpoint: string; expiresInSeconds: number }> =>
  ({ endpoint: `/api/download?token=${await signToken(env, id)}`, expiresInSeconds: TOKEN_TTL });

/** Vérifie auprès de Stripe (source de vérité), puis régénère si le PDF manque. */
export async function resend(env: Env, id: string): Promise<void> {
  const session = await stripeClient(env).checkout.sessions.retrieve(id, { expand: ["payment_intent.latest_charge"] });
  if (session.payment_status !== "paid") throw new ApiError(403, "ORDER_NOT_PAID", "Commande non payée");
  const intent = typeof session.payment_intent === "object" ? session.payment_intent : null;
  const charge = intent && typeof intent.latest_charge === "object" ? intent.latest_charge : null;
  if (charge?.refunded || charge?.disputed || (await isRefunded(env, id))) throw new ApiError(403, "ORDER_REFUNDED", "Accès révoqué");
  if (Date.now() / 1000 - session.created > DRAFT_TTL - DAY) throw new ApiError(410, "ORDER_EXPIRED", "Délai de conservation dépassé");
  if (!(await env.ORDERS.head(pdfKey(id)))) await fulfil(env, { ...session, payment_intent: intent?.id ?? null });
}
