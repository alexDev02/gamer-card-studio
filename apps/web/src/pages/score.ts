import { TRADE_RULES } from "@gcs/deck-core";
import { cardView, drawDeck } from "../ui/card";
import { game, h, lang, mount, params, t } from "../ui/common";

const seed = params.get("s") ?? "";
const slot = Number(params.get("c"));
const d = params.get("d");
const valid = params.get("v") === "1" && params.get("a") === "studio-a" && /^[0-9a-f]{32}$/.test(seed)
  && Number.isInteger(slot) && slot >= 1 && slot <= 5 && (d === null || d === "2");
const card = valid ? drawDeck("studio-a", seed, d === "2" ? "duo-second" : "solo").cards[slot - 1] : undefined;

function reveal(): Node[] {
  if (!card) return [h("p", { class: "error" }, t.badLink), h("a", { href: `/decks/studio-a?lang=${lang}` }, t.create)];
  const view = h("div", { class: "deck xray" }, cardView(card, "X-Ray", false));
  const button = h("button", { type: "button", "aria-pressed": "false" }, t.xray);
  button.addEventListener("click", () => button.setAttribute("aria-pressed", String(view.classList.toggle("on"))));
  return [button, view];
}

mount(h("h1", {}, t.xray), ...reveal(), h("section", { class: "panel" }, h("h2", {}, t.rules),
  h("ul", {}, ...TRADE_RULES.map((id) => h("li", {}, h("strong", {}, game.trade.rules[id].title), ` — ${game.trade.rules[id].text}`)))));
