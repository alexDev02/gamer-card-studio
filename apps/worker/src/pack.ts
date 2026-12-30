import { preflightPack, renderPack, PackRenderError, type PackSpec, type Tier } from "@gcs/deck-core/pack";
import { avatarEnabled, proofKey, requireRights } from "./avatar";
import { ApiError, DRAFT_TTL, json, type Env } from "./http";

/** Prix en centimes. [P] starter et seasonal à confirmer. */
const price = (env: Env, tier: Tier): number => {
  const raw = { starter: env.PRICE_STARTER_CENTS, full: env.PRICE_FULL_CENTS, seasonal: env.PRICE_SEASONAL_CENTS }[tier];
  const cents = Number(raw ?? { starter: 490, full: 890, seasonal: 1090 }[tier]);
  if (!Number.isInteger(cents) || cents < 50) throw new ApiError(500, "PRICE_NOT_CONFIGURED", "Offre indisponible");
  return cents;
};

/** Valide le pack, fige le brouillon et renvoie les éléments de la session Stripe. */
export async function preparePack(env: Env, body: Record<string, unknown>) {
  const result = preflightPack(body["spec"]);
  if (!result.passed || !result.sha256) {
    throw new ApiError(422, "PREFLIGHT_FAILED", "Pack refusé", result.errors.map((e) => ({ path: e.field, reason: e.code })));
  }
  const spec = body["spec"] as PackSpec;
  if (/[^\x20-\x7E\u00A0-\u00FF]/.test(spec.persona.username)) throw new ApiError(422, "PREFLIGHT_FAILED", "Pseudo non imprimable");
  let avatarKey = "";
  if (spec.avatar.source === "roblox" && avatarEnabled(env)) {
    requireRights(env, body);
    const bonus = Number((body["bonus"] as number | undefined) ?? 0);
    avatarKey = await proofKey(env, spec.persona.username, bonus, body["proof"]);
  }
  const draftKey = `draft:${result.sha256}`;
  await env.STATE.put(draftKey, JSON.stringify(spec), { expirationTtl: DRAFT_TTL });
  return {
    spec, amount: price(env, spec.tier), name: `Kids Play Pack pack ${spec.tier}`,
    metadata: {
      product: "pack", offer_tier: "v1_pdf", locale: spec.locale === "en" ? "en-US" : "fr-FR", deck_seed: spec.seed,
      deck_spec_sha256: result.sha256, draft_kv_key: draftKey, ...(avatarKey
        ? { avatar_0: avatarKey, rights_certified_at: new Date().toISOString(), rights_text_version: env.ROBLOX_RIGHTS_TEXT_VERSION ?? "" } : {}),
    },
  };
}

export async function renderPackDraft(env: Env, draft: unknown, sha: string | undefined, avatarPng: Uint8Array | null, bustPng: Uint8Array | null = null): Promise<Uint8Array> {
  const result = preflightPack(draft);
  if (!result.passed || result.sha256 !== sha) throw new PackRenderError("draft", null, "DRAFT_MISSING_OR_ALTERED");
  return renderPack(draft as PackSpec, { landingUrl: `${env.PUBLIC_BASE_URL}/`, avatarPng, bustPng });
}
export const packCheckoutResponse = (url: string | null): Response => json({ url });
