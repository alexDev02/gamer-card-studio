import { buildScoreUrl, createEditionSeed, deriveDeckSeed, HOUSE_AVATARS, preflight, type DeckSpec, type DeckVariant, type PlayerDeck } from "@gcs/deck-core";
import { cardView, drawDeck } from "../ui/card";
import { API_ENABLED, h, lang, mount, t } from "../ui/common";

const BASE_URL = String(import.meta.env["VITE_PUBLIC_BASE_URL"] ?? location.origin);
const SITE_KEY = String(import.meta.env["VITE_TURNSTILE_SITE_KEY"] ?? "");
let seeds = [createEditionSeed(), createEditionSeed()] as const;

const handleInput = (): HTMLInputElement => h("input", { maxlength: "20", required: "", autocomplete: "off" });
const handle = handleInput();
const rival = handleInput();
const avatar = h("select", {}, ...HOUSE_AVATARS.map((a) => h("option", { value: a }, a)));
const offer = h("select", {}, h("option", { value: "solo" }, t.solo), h("option", { value: "duo" }, t.duo));
const rivalField = h("label", { class: "field" }, t.rival, rival);
const decks = h("div", {});

function player(name: string, editionSeed: string, variant: DeckVariant): PlayerDeck {
  const deckSeed = deriveDeckSeed({ adapterId: "studio-a", playerRef: name, editionSeed });
  return {
    handle: name.trim(), avatarSource: "house", avatarRef: avatar.value as PlayerDeck["avatarRef"], editionSeed, deckSeed,
    cards: drawDeck("studio-a", deckSeed, variant).cards.map((c) => ({
      ...c, customPunchline: null, allowTranslation: false,
      qrTarget: buildScoreUrl({ baseUrl: BASE_URL, adapterId: "studio-a", deckSeed, slot: c.slot, lang, variant }),
    })),
  };
}

function render(): void {
  const duo = offer.value === "duo";
  rivalField.hidden = !duo;
  rival.disabled = !duo;
  const row = (p: PlayerDeck): HTMLElement =>
    h("div", { class: "deck" }, ...p.cards.map((c) => cardView(c, `${p.handle} · ${p.avatarRef}`, true)));
  decks.replaceChildren(row(player(handle.value, seeds[0], "solo")),
    ...(duo ? [row(player(rival.value, seeds[1], "duo-second"))] : []));
}

const reroll = h("button", { type: "button" }, t.reroll);
reroll.addEventListener("click", () => { seeds = [createEditionSeed(), createEditionSeed()]; render(); });
[handle, rival, avatar, offer].forEach((el) => el.addEventListener("input", render));

const optin = h("input", { type: "checkbox" });
const email = h("input", { type: "email", autocomplete: "email" });
const emailField = h("label", { class: "field" }, t.email, email);
const syncEmail = (): void => { emailField.hidden = !optin.checked; email.disabled = !optin.checked; email.required = optin.checked; };
optin.addEventListener("change", syncEmail);
const waiver = h("input", { type: "checkbox", required: "" });
const turnstile = h("div", { class: "cf-turnstile note", "data-sitekey": SITE_KEY }, SITE_KEY ? "" : t.turnstile);
const status = h("p", { role: "status", class: "error" });
const pay = h("button", { type: "submit", class: "primary" }, t.pay);
pay.disabled = !API_ENABLED;

const form = h("form", { class: "panel" },
  h("h2", {}, t.parent), h("label", { class: "field" }, t.handle, handle), h("label", { class: "field" }, t.avatar, avatar),
  h("label", { class: "field" }, t.offer, offer), rivalField, h("p", { class: "note" }, `${t.noAccount} ${t.pod}`),
  h("label", {}, optin, t.optin), emailField, h("label", {}, waiver, t.waiver), turnstile, pay,
  h("p", { class: "note" }, API_ENABLED ? "" : t.soon), status);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!API_ENABLED) return;
  const spec: DeckSpec = {
    schemaVersion: "1.2.0", engineVersion: 1, adapterId: "studio-a", locale: lang === "en" ? "en-US" : "fr-FR",
    scope: { type: "edition", value: "v1" }, primary: player(handle.value, seeds[0], "solo"),
    duo: offer.value === "duo" ? player(rival.value, seeds[1], "duo-second") : null,
  };
  const turnstileToken = String(new FormData(form).get("cf-turnstile-response") ?? "");
  if (!preflight(spec, { baseUrl: BASE_URL }).passed || !turnstileToken) { status.textContent = t.invalid; return; }
  pay.disabled = true;
  try {
    const res = await fetch("/api/checkout", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spec, turnstileToken, withdrawalWaiver: waiver.checked, emailOptIn: optin.checked,
        ...(optin.checked ? { parentEmail: email.value } : {}) }),
    });
    const body = (await res.json()) as { url?: unknown };
    const url = new URL(String(body.url));
    if (!res.ok || url.origin !== "https://checkout.stripe.com") throw new Error("checkout");
    location.assign(url);
  } catch {
    status.textContent = t.failed;
    pay.disabled = false;
  }
});

mount(h("h1", {}, t.title), h("div", { class: "row" }, reroll), decks, form);
syncEmail();
render();
if (SITE_KEY) document.head.append(h("script", { src: "https://challenges.cloudflare.com/turnstile/v0/api.js", defer: "" }));
