/** Avatars maison originaux, repère 100×100. Les mêmes tracés servent au web (SVG) et au PDF. */
export const GAME_MODES = ["balanced", "obby", "arena", "tycoon"] as const;
export type GameMode = (typeof GAME_MODES)[number];
export const AVATAR_THEMES = ["adventure", "arcade", "future", "nature", "sport"] as const;
export type AvatarTheme = (typeof AVATAR_THEMES)[number];
export const MODELS_PER_THEME = 4;
export const modelIds = (theme: AvatarTheme): string[] =>
  Array.from({ length: MODELS_PER_THEME }, (_, i) => `${theme}-${i + 1}`);
export interface Shape { readonly d: string; readonly fill: string }

const LOOK: Record<AvatarTheme, { bg: string; main: string; extra: string }> = {
  adventure: { bg: "#3F6212", main: "#A16207", extra: "M22 30 L50 8 L78 30 Z" },
  arcade: { bg: "#581C87", main: "#EC4899", extra: "M48 8 H52 V26 H48 Z M44 4 H56 V12 H44 Z" },
  future: { bg: "#0C4A6E", main: "#38BDF8", extra: "M27 38 H73 V48 H27 Z" },
  nature: { bg: "#14532D", main: "#22C55E", extra: "M50 26 Q52 4 76 8 Q72 28 50 26 Z" },
  sport: { bg: "#7C2D12", main: "#F97316", extra: "M27 30 H73 V38 H27 Z" },
};
const HEADS = [
  "M28 45 A22 22 0 1 0 72 45 A22 22 0 1 0 28 45 Z",
  "M30 24 H70 V66 H30 Z",
  "M50 20 L74 34 V56 L50 70 L26 56 V34 Z",
  "M28 26 H72 L64 68 H36 Z",
] as const;
const SKINS = ["#FDE68A", "#E9B48A", "#C68642", "#8D5524"] as const;

export function avatarShapes(theme: AvatarTheme, modelId: string): Shape[] {
  const i = Math.max(0, modelIds(theme).indexOf(modelId));
  const look = LOOK[theme];
  const eyes = i % 2 === 0
    ? "M39 44 H45 V50 H39 Z M55 44 H61 V50 H55 Z"
    : "M38 47 A4 4 0 1 0 46 47 A4 4 0 1 0 38 47 Z M54 47 A4 4 0 1 0 62 47 A4 4 0 1 0 54 47 Z";
  return [
    { d: "M0 0 H100 V100 H0 Z", fill: look.bg },
    { d: "M18 100 Q20 68 50 68 Q80 68 82 100 Z", fill: look.main },
    { d: HEADS[i] ?? HEADS[0], fill: SKINS[i] ?? SKINS[0] },
    { d: look.extra, fill: theme === "future" ? "#E0F2FE" : look.main },
    { d: eyes, fill: "#111827" },
    { d: "M42 58 Q50 64 58 58 L56 56 Q50 60 44 56 Z", fill: "#111827" },
  ];
}
