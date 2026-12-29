import { avatarShapes, drawDeck, type AvatarTheme, type Card } from "@gcs/deck-core";
import { game, h, t } from "./common";

export type { Card };
export { drawDeck };

export function presetArt(theme: AvatarTheme, modelId: string): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", game.models[modelId as keyof typeof game.models] ?? "");
  svg.append(...avatarShapes(theme, modelId).map((s) => {
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", s.d);
    path.setAttribute("fill", s.fill);
    return path;
  }));
  return svg;
}

export function cardView(card: Card, owner: string, watermark: boolean, art?: Element): HTMLElement {
  const text = game.cards[card.key as keyof typeof game.cards];
  const s = card.stats;
  const stat = (label: string, value: number): HTMLElement => h("span", {}, `${label} ${value}`);
  const el = h("article", { class: `card ${card.rarity}` },
    h("div", { class: "stats head" }, h("span", {}, game.rarities[card.rarity]), h("strong", {}, `${game.stats.ovr} ${s.ovr}`)),
    h("div", { class: "art" }, ...(art ? [art] : []), owner),
    h("h3", {}, text.title), h("p", {}, text.ability), h("p", { class: "note" }, text.flavor),
    h("div", { class: "stats column" }, stat(game.stats.rig, s.rig), stat(game.stats.vel, s.vel), stat(game.stats.aura, s.aura)));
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
