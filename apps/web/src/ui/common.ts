import en from "@gcs/deck-core/locales/en.json";
import fr from "@gcs/deck-core/locales/fr.json";
import uiEn from "../locales/ui.en.json";
import uiFr from "../locales/ui.fr.json";
import "../styles/main.css";

export const params = new URLSearchParams(location.search);
export const lang: "fr" | "en" = params.get("lang") === "en" ? "en" : "fr";
export const t: typeof uiFr = lang === "en" ? uiEn : uiFr;
export const game: typeof fr = lang === "en" ? en : fr;
/** Activé quand le Worker (Lot 3) existe : aucun appel réseau avant. */
export const API_ENABLED = import.meta.env["VITE_API_ENABLED"] === "true";

/** Construit le DOM sans innerHTML : les saisies restent du texte. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, attrs: Record<string, string> = {}, ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}

export function mount(...content: Node[]): void {
  document.documentElement.lang = lang;
  const other = new URLSearchParams(params);
  other.set("lang", lang === "fr" ? "en" : "fr");
  document.querySelector("#app")?.replaceChildren(
    h("header", {}, h("a", { href: `/?lang=${lang}` }, "Kids Play Pack"),
      h("a", { href: `/merci?lang=${lang}` }, t.findPdf),
      h("a", { href: `?${other.toString()}` }, lang === "fr" ? "EN" : "FR")),
    h("main", {}, ...content),
    h("footer", { class: "note" }, `${game.legal.independentDisclaimer} ${game.legal.playfulDraw}`),
  );
}
