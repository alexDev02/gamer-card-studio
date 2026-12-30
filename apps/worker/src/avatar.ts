import { normalizePlayerRef, signalBonus, type PlayerDeck } from "@gcs/deck-core";
import { ApiError, checkTurnstile, json, rateLimit, readJson, sign, type Env } from "./http";
import { fetchRobloxAvatar } from "./roblox-avatar";

export const avatarEnabled = (env: Env): boolean => env.ROBLOX_AVATAR_ENABLED === "true" && env.APP_ENV !== "prod";
const draftKey = (proof: string): string => `staging/avatar-drafts/${proof}.png`;
export const bustKeyOf = (key: string): string => key.replace(/\.png$/, "-bust.png");
const dataUrl = (png: Uint8Array): string => {
  let binary = "";
  for (const byte of png) binary += String.fromCharCode(byte);
  return `data:image/png;base64,${btoa(binary)}`;
};
const proofFor = (env: Env, handle: string, bonus: number): Promise<string> =>
  sign(env, `avatar|${normalizePlayerRef(handle)}|${bonus}`);

export function requireRights(env: Env, body: Record<string, unknown>): void {
  if (body["avatarRightsCertified"] !== true || body["rightsTextVersion"] !== env.ROBLOX_RIGHTS_TEXT_VERSION) {
    throw new ApiError(400, "RIGHTS_REQUIRED", "Confirmation des droits requise");
  }
}

/** Aperçu avant paiement : brouillon privé, supprimé par la règle de cycle de vie. */
export async function avatarPreview(req: Request, env: Env): Promise<Response> {
  await rateLimit(req, env, "avatar", 6);
  const body = await readJson(req);
  if (!avatarEnabled(env)) return json({ found: false });
  requireRights(env, body);
  await checkTurnstile(body["turnstileToken"], env);
  const handle = typeof body["pseudo"] === "string" ? body["pseudo"] : "";
  const result = await fetchRobloxAvatar(handle, { badges: env.ROBLOX_SIGNALS_BADGES_ENABLED === "true" });
  if (!result) return json({ found: false });
  const bonus = signalBonus(result.signals);
  const proof = await proofFor(env, handle, bonus);
  await env.ORDERS.put(draftKey(proof), result.png, { httpMetadata: { contentType: "image/png" } });
  if (result.bust) await env.ORDERS.put(bustKeyOf(draftKey(proof)), result.bust, { httpMetadata: { contentType: "image/png" } });
  return json({ found: true, bonus, proof, view: result.view, image: dataUrl(result.png), ...(result.bust ? { bust: dataUrl(result.bust) } : {}) });
}

/** Un bonus n'est accepté que s'il vient d'un aperçu signé par le serveur. */
export async function verifyProof(env: Env, player: PlayerDeck, proof: unknown): Promise<string> {
  if (player.avatarSource !== "roblox" || !avatarEnabled(env)) {
    if (player.bonus !== 0) throw new ApiError(400, "BAD_REQUEST", "Bonus non autorisé");
    return "";
  }
  if (proof !== (await proofFor(env, player.handle, player.bonus))) {
    throw new ApiError(400, "AVATAR_PROOF_INVALID", "Relancez la recherche de l’avatar");
  }
  return draftKey(proof as string);
}

/** Vérifie l'aperçu signé et renvoie la clé R2 du brouillon. */
export async function proofKey(env: Env, handle: string, bonus: number, proof: unknown): Promise<string> {
  if (typeof proof !== "string" || proof !== (await proofFor(env, handle, bonus))) {
    throw new ApiError(400, "AVATAR_PROOF_INVALID", "Relancez la recherche de l’avatar");
  }
  return draftKey(proof);
}
