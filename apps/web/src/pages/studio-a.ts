import { buildPlayer, createEditionSeed, GAME_MODES, preflight, type DeckSpec, type DeckVariant, type GameMode, type PlayerDeck } from "@gcs/deck-core";
import { avatarBlock } from "../ui/avatar-block";
import { cardView, presetArt } from "../ui/card";
import { API_ENABLED, game, h, lang, mount, t } from "../ui/common";

const env = import.meta.env;
const BASE_URL = String(env["VITE_PUBLIC_BASE_URL"] || location.origin);
const SITE_KEY = String(env["VITE_TURNSTILE_SITE_KEY"] ?? "");
const ROBLOX = API_ENABLED && env["VITE_ROBLOX_AVATAR_ENABLED"] === "true";
const RIGHTS_VERSION = String(env["VITE_ROBLOX_RIGHTS_TEXT_VERSION"] ?? "v1-staging-2026-12");
let seeds = [createEditionSeed(), createEditionSeed()] as const;

const input = (id: string): HTMLInputElement => h("input", { id, name: id, maxlength: "20", required: "", autocomplete: "off" });
const check = (id: string, name = id): HTMLInputElement => h("input", { type: "checkbox", id, name });
const field = (label: string, control: HTMLElement): HTMLElement => h("label", { class: "field" }, label, control);
const handle = input("handle");
const rival = input("rival");
const offer = h("select", { id: "offer", name: "offer" }, h("option", { value: "solo" }, t.solo), h("option", { value: "duo" }, t.duo));
const mode = h("select", { id: "game-mode", name: "gameMode" }, ...GAME_MODES.map((m) => h("option", { value: m }, game.modes[m])));
const rights = check("avatar-rights-certified", "avatarRightsCertified");
const rivalField = field(t.rival, rival);
const status = h("p", { role: "status", class: "error" });
const decks = h("div", {});

const turnstileToken = (): string => String(new FormData(form).get("cf-turnstile-response") ?? "");
const resetTurnstile = (): void => (window as unknown as { turnstile?: { reset(): void } }).turnstile?.reset();

async function search(index: 0 | 1): Promise<void> {
  const block = blocks[index];
  const pseudo = (index ? rival : handle).value.trim();
  if (!rights.checked || !pseudo || !turnstileToken()) { status.textContent = t.need; return; }
  try {
    const res = await fetch("/api/avatar-preview", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pseudo, avatarRightsCertified: true, rightsTextVersion: RIGHTS_VERSION, turnstileToken: turnstileToken() }) });
    const data = (await res.json()) as { found?: boolean; bonus?: number; proof?: string; image?: string };
    // Réponse ignorée si le pseudo ou la case ont changé entre-temps.
    if (pseudo !== (index ? rival : handle).value.trim() || !rights.checked) return;
    if (data.found && data.image?.startsWith("data:image/png;base64,")) {
      Object.assign(block.choice, { source: "roblox", bonus: data.bonus ?? 0, proof: data.proof ?? "", image: data.image });
      status.textContent = t.mine;
    } else {
      block.openGallery();
      status.textContent = t.none;
    }
  } catch {
    block.openGallery();
    status.textContent = t.none;
  } finally {
    resetTurnstile();
    render();
  }
}
const block = (i: 0 | 1, title: string) => avatarBlock(`avatar${i + 1}`, title, () => render(), ROBLOX ? () => void search(i) : null);
const blocks = [block(0, t.player1), block(1, t.player2)] as const;

function player(i: 0 | 1, variant: DeckVariant): PlayerDeck {
  const c = blocks[i].choice;
  return buildPlayer({ handle: (i ? rival : handle).value, editionSeed: seeds[i], gameMode: mode.value as GameMode, variant,
    avatarSource: c.source, avatarThemeId: c.theme, avatarModelId: c.model, bonus: c.bonus, baseUrl: BASE_URL, lang });
}

function render(): void {
  const duo = offer.value === "duo";
  rivalField.hidden = !duo;
  rival.disabled = !duo;
  if (!duo) { rival.value = ""; blocks[1].reset(); }
  blocks[1].root.hidden = !duo;
  const row = (i: 0 | 1, variant: DeckVariant): HTMLElement => {
    const p = player(i, variant);
    const c = blocks[i].choice;
    return h("div", { class: "deck" }, ...p.cards.map((card) => cardView(card, p.handle, true,
      c.source === "roblox" ? h("img", { src: c.image, alt: "" }) : presetArt(c.theme, c.model))));
  };
  decks.replaceChildren(row(0, "solo"), ...(duo ? [row(1, "duo-second")] : []));
}

const reroll = h("button", { type: "button" }, t.reroll);
reroll.addEventListener("click", () => { seeds = [createEditionSeed(), createEditionSeed()]; render(); });
// Changer de pseudo ou retirer la confirmation annule l'avatar importé.
handle.addEventListener("input", () => { blocks[0].reset(); render(); });
rival.addEventListener("input", () => { blocks[1].reset(); render(); });
rights.addEventListener("change", () => { if (!rights.checked) blocks.forEach((b) => b.reset()); render(); });
offer.addEventListener("change", () => render());
mode.addEventListener("change", () => render());

const optin = check("optin");
const email = h("input", { type: "email", id: "parent-email", name: "parent-email", autocomplete: "email" });
const emailField = h("label", { class: "field" }, t.email, email, h("span", { class: "note" }, t.emailNote));
const syncEmail = (): void => { emailField.hidden = !optin.checked; email.disabled = !optin.checked; email.required = optin.checked; };
optin.addEventListener("change", syncEmail);
const waiver = check("waiver");
waiver.required = true;
const pay = h("button", { type: "submit", class: "primary" }, t.order);
pay.disabled = !API_ENABLED;

const form = h("form", {},
  h("div", { class: "panel" }, field(t.handle, handle), field(t.offer, offer), rivalField, field(t.style, mode),
    ...(ROBLOX ? [h("label", {}, rights, t.rights)] : []), blocks[0].root, blocks[1].root,
    h("div", { class: "cf-turnstile note", "data-sitekey": SITE_KEY }, SITE_KEY ? "" : t.turnstile), status, reroll),
  decks,
  h("div", { class: "panel" }, h("h2", {}, t.parent), h("p", { class: "note" }, `${t.noAccount} ${t.pod}`),
    h("label", {}, optin, t.optin), emailField, h("label", {}, waiver, t.waiver), pay,
    h("p", { class: "note" }, API_ENABLED ? "" : t.soon)));

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!API_ENABLED) return;
  const duo = offer.value === "duo";
  const spec: DeckSpec = {
    schemaVersion: "1.3.0", engineVersion: 2, gameMode: mode.value as GameMode, adapterId: "studio-a",
    locale: lang === "en" ? "en-US" : "fr-FR", scope: { type: "edition", value: "v1" },
    primary: player(0, "solo"), duo: duo ? player(1, "duo-second") : null,
  };
  if (!preflight(spec, { baseUrl: BASE_URL }).passed || !turnstileToken()) { status.textContent = t.invalid; return; }
  pay.disabled = true;
  try {
    const res = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spec, turnstileToken: turnstileToken(), withdrawalWaiver: waiver.checked, emailOptIn: optin.checked,
        ...(optin.checked ? { parentEmail: email.value } : {}),
        avatarRightsCertified: rights.checked, rightsTextVersion: RIGHTS_VERSION,
        proofs: [blocks[0].choice.proof, blocks[1].choice.proof] }) });
    const body = (await res.json()) as { url?: unknown };
    const url = new URL(String(body.url));
    if (!res.ok || url.origin !== "https://checkout.stripe.com") throw new Error("checkout");
    location.assign(url);
  } catch {
    status.textContent = t.failed;
    resetTurnstile();
    pay.disabled = false;
  }
});

mount(h("h1", {}, t.title), h("p", {}, t.intro), form);
syncEmail();
render();
if (SITE_KEY) document.head.append(h("script", { src: "https://challenges.cloudflare.com/turnstile/v0/api.js", defer: "" }));
