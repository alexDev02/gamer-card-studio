import { drawDeck, type Card } from "@gcs/deck-core";
import { game, h, t } from "./common";

export type { Card };
export { drawDeck };

export function cardView(card: Card, owner: string, watermark: boolean): HTMLElement {
  const text = game.cards[card.key as keyof typeof game.cards];
  const s = card.stats;
  const el = h("article", { class: `card ${card.rarity}` },
    h("div", { class: "stats" }, h("span", {}, `${card.rarity} ${game.rarities[card.rarity]}`), h("strong", {}, `OVR ${s.ovr}`)),
    h("div", { class: "art" }, owner),
    h("h3", {}, text.title), h("p", {}, text.ability), h("p", { class: "note" }, text.flavor),
    h("div", { class: "stats" }, `RIG ${s.rig}`, h("span", {}, `VEL ${s.vel}`), h("span", {}, `AURA ${s.aura}`)));
  if (watermark) el.append(h("div", { class: "mark", "aria-hidden": "true" }, t.preview.toUpperCase()));

  const move = (e: PointerEvent): void => {
    const r = el.getBoundingClientRect();
    el.style.setProperty("--x", `${((e.clientX - r.left) / r.width) * 100}%`);
    el.style.setProperty("--y", `${((e.clientY - r.top) / r.height) * 100}%`);
    el.classList.add("foil");
  };
  const off = (): void => el.classList.remove("foil");
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerdown", move);
  el.addEventListener("pointerleave", off);
  el.addEventListener("pointercancel", off);
  return el;
}
