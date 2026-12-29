import { AVATAR_THEMES, modelIds, type AvatarTheme } from "@gcs/deck-core";
import { presetArt } from "./card";
import { game, h, t } from "./common";

export interface AvatarChoice {
  source: "roblox" | "preset"; theme: AvatarTheme; model: string;
  bonus: number; proof: string; image: string;
}

/** Galerie par thème ; l'avatar importé reste facultatif et remplaçable à tout moment. */
export function avatarBlock(id: string, title: string, onChange: () => void, onSearch: (() => void) | null) {
  const choice: AvatarChoice = { source: "preset", theme: "adventure", model: "adventure-1", bonus: 0, proof: "", image: "" };
  const theme = h("select", { id: `${id}-theme`, name: `${id}-theme` },
    ...AVATAR_THEMES.map((k) => h("option", { value: k }, game.themes[k])));
  const gallery = h("div", { class: "gallery" });
  const panel = h("div", {}, h("label", { class: "field" }, t.theme, theme), gallery);
  panel.hidden = onSearch !== null;

  const reset = (): void => { Object.assign(choice, { source: "preset", bonus: 0, proof: "", image: "" }); };
  const draw = (): void => {
    gallery.replaceChildren(...modelIds(choice.theme).map((m) => {
      const b = h("button", { type: "button", "aria-pressed": String(choice.source === "preset" && m === choice.model) },
        presetArt(choice.theme, m), h("span", {}, game.models[m as keyof typeof game.models]));
      b.addEventListener("click", () => { reset(); choice.model = m; draw(); onChange(); });
      return b;
    }));
  };
  theme.addEventListener("change", () => {
    reset();
    choice.theme = theme.value as AvatarTheme;
    choice.model = modelIds(choice.theme)[0] ?? "";
    draw();
    onChange();
  });

  const other = h("button", { type: "button" }, t.choose);
  other.addEventListener("click", () => { panel.hidden = false; reset(); draw(); onChange(); });
  const search = h("button", { type: "button" }, t.tryRoblox);
  search.addEventListener("click", () => onSearch?.());
  const root = h("fieldset", {}, h("legend", {}, title), ...(onSearch ? [h("div", { class: "row" }, search, other)] : []), panel);
  draw();
  return { root, choice, reset, openGallery: (): void => { panel.hidden = false; reset(); draw(); } };
}
