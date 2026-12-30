import { createEditionSeed } from "@gcs/deck-core";
import { buildPack, preflightPack, renderPack, SEASONS, TIERS, type PackSpec } from "@gcs/deck-core/pack";
import { avatarBlock } from "../ui/avatar-block";
import { API_ENABLED, h, lang, mount, t } from "../ui/common";

const env = import.meta.env;
const SITE_KEY = String(env["VITE_TURNSTILE_SITE_KEY"] ?? "");
const ROBLOX = API_ENABLED && env["VITE_ROBLOX_AVATAR_ENABLED"] === "true";
const RIGHTS_VERSION = String(env["VITE_ROBLOX_RIGHTS_TEXT_VERSION"] ?? "v1-staging-2026-12");
const p = t.pack;
const seed = createEditionSeed();

const field = (label: string, control: HTMLElement): HTMLElement => h("label", { class: "field" }, label, control);
const select = (id: string, options: Record<string, string>, keys: readonly string[], value: string): HTMLSelectElement => {
  const el = h("select", { id, name: id }, ...keys.map((k) => h("option", { value: k }, options[k] ?? k)));
  el.value = value;
  return el;
};
const check = (id: string): HTMLInputElement => h("input", { type: "checkbox", id, name: id });
const handle = h("input", { id: "handle", name: "handle", maxlength: "20", required: "", autocomplete: "off" });
const tier = select("tier", p.tiers, TIERS, "full");
const season = select("season", p.seasons, SEASONS, "standard");
const ink = select("ink", p.inks, ["color", "eco"], "color");
const level = select("level", p.levels, ["1", "2", "3"], "2");
const answers = check("answers");
answers.checked = true;
const rights = check("avatar-rights-certified");
const status = h("p", { role: "status", class: "note" });
const preview = h("div", {});
const token = (): string => String(new FormData(form).get("cf-turnstile-response") ?? "");
const resetToken = (): void => (window as unknown as { turnstile?: { reset(): void } }).turnstile?.reset();

async function search(): Promise<void> {
  const pseudo = handle.value.trim();
  if (!rights.checked || !pseudo || !token()) { status.textContent = t.need; return; }
  try {
    const res = await fetch("/api/avatar-preview", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pseudo, avatarRightsCertified: true, rightsTextVersion: RIGHTS_VERSION, turnstileToken: token() }) });
    const data = (await res.json()) as { found?: boolean; bonus?: number; proof?: string; image?: string; bust?: string };
    if (pseudo !== handle.value.trim() || !rights.checked) return;
    if (data.found && data.image?.startsWith("data:image/png;base64,")) {
      Object.assign(block.choice, { source: "roblox", bonus: data.bonus ?? 0, proof: data.proof ?? "", image: data.image });
      bustImage = data.bust?.startsWith("data:image/png;base64,") ? data.bust : "";
      status.textContent = t.mine;
    } else { block.openGallery(); status.textContent = t.none; }
  } catch { block.openGallery(); status.textContent = t.none; }
  finally { resetToken(); stale(); }
}
const block = avatarBlock("avatar1", t.player1, () => stale(), ROBLOX ? () => void search() : null);

function spec(): PackSpec {
  const c = block.choice;
  return buildPack({ username: handle.value, seed, tier: tier.value as PackSpec["tier"], season: season.value as PackSpec["season"],
    locale: lang, inkMode: ink.value as PackSpec["inkMode"], level: Number(level.value) as PackSpec["level"], answers: answers.checked,
    avatar: { source: c.source, themeId: c.theme, modelId: c.model } });
}

let previewUrl = "";
let bustImage = "";
const bytesOf = async (url: string): Promise<Uint8Array> => new Uint8Array(await (await fetch(url)).arrayBuffer());
/** Un choix modifié périme l'aperçu. */
function stale(): void { URL.revokeObjectURL(previewUrl); previewUrl = ""; preview.replaceChildren(); }

const see = h("button", { type: "button" }, p.seePreview);
see.addEventListener("click", async () => {
  if (!handle.reportValidity()) return;
  see.disabled = true;
  try {
    const current = spec();
    const imported = block.choice.source === "roblox";
    const image = imported ? await bytesOf(block.choice.image) : null;
    const bust = imported && bustImage ? await bytesOf(bustImage) : null;
    const bytes = await renderPack(current, { landingUrl: `${location.origin}/`, avatarPng: image, bustPng: bust, preview: true });
    stale();
    previewUrl = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
    preview.replaceChildren(h("p", {}, h("a", { href: previewUrl, target: "_blank" }, p.openPreview)),
      h("iframe", { src: previewUrl, title: p.seePreview, class: "preview" }));
    status.textContent = "";
  } catch { status.textContent = t.invalid; }
  see.disabled = false;
});

const optin = check("optin");
const email = h("input", { type: "email", id: "parent-email", name: "parent-email", autocomplete: "email" });
const emailField = h("label", { class: "field" }, t.email, email, h("span", { class: "note" }, t.emailNote));
const syncEmail = (): void => { emailField.hidden = !optin.checked; email.disabled = !optin.checked; email.required = optin.checked; };
optin.addEventListener("change", syncEmail);
const waiver = check("waiver");
waiver.required = true;
const pay = h("button", { type: "submit", class: "primary" }, p.order);
pay.disabled = !API_ENABLED;

const form = h("form", {},
  h("div", { class: "panel" }, field(t.handle, handle), field(p.tier, tier), field(p.season, season), field(p.ink, ink), field(p.level, level),
    h("label", {}, answers, p.answers), ...(ROBLOX ? [h("label", {}, rights, t.rights)] : []), block.root,
    h("div", { class: "cf-turnstile note", "data-sitekey": SITE_KEY }, SITE_KEY ? "" : t.turnstile), status, see),
  preview,
  h("div", { class: "panel" }, h("h2", {}, t.parent), h("p", { class: "note" }, `${t.noAccount} ${p.notice}`),
    h("label", {}, optin, t.optin), emailField, h("label", {}, waiver, t.waiver), pay, h("p", { class: "note" }, API_ENABLED ? "" : t.soon)));

[tier, season, ink, level, answers].forEach((el) => el.addEventListener("change", stale));
handle.addEventListener("input", () => { block.reset(); stale(); });
rights.addEventListener("change", () => { if (!rights.checked) block.reset(); stale(); });

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!API_ENABLED) return;
  const current = spec();
  if (!preflightPack(current).passed || !token()) { status.textContent = t.invalid; return; }
  pay.disabled = true;
  try {
    const res = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spec: current, turnstileToken: token(), withdrawalWaiver: waiver.checked, emailOptIn: optin.checked,
        ...(optin.checked ? { parentEmail: email.value } : {}), avatarRightsCertified: rights.checked, rightsTextVersion: RIGHTS_VERSION,
        bonus: block.choice.bonus, proof: block.choice.proof }) });
    const body = (await res.json()) as { url?: unknown };
    const url = new URL(String(body.url));
    if (!res.ok || url.origin !== "https://checkout.stripe.com") throw new Error("checkout");
    location.assign(url);
  } catch { status.textContent = t.failed; resetToken(); pay.disabled = false; }
});

mount(h("h1", {}, p.title), h("p", {}, p.intro), form);
syncEmail();
if (SITE_KEY) document.head.append(h("script", { src: "https://challenges.cloudflare.com/turnstile/v0/api.js", defer: "" }));
