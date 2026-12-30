import { z } from "zod";
import { AVATAR_THEMES, modelIds } from "../catalog";
import { canonicalJson } from "../preflight";
import { sha256Hex } from "../sha256";
import en from "./en.json";
import fr from "./fr.json";

export const TIERS = ["starter", "full", "seasonal"] as const;
export const SEASONS = ["standard", "holidays", "halloween", "christmas"] as const;
export const PAGE_TYPES = ["cover", "coloring_games", "postcard", "bookmark", "answers",
  "coloring_cards", "color_cards", "notepad", "card_box"] as const; // les 4 derniers : Lot C
export type Tier = (typeof TIERS)[number];
export type Season = (typeof SEASONS)[number];
export type PageType = (typeof PAGE_TYPES)[number];
export const packText = (locale: "fr" | "en"): typeof fr => (locale === "en" ? en : fr);

/** Tirage reproductible : même seed et même clé = même entier dans [0, n[. */
export const roll = (seed: string, key: string, n: number): number =>
  Number.parseInt(sha256Hex(`${seed}:${key}`).slice(0, 8), 16) % n;
export const pick = <T>(seed: string, key: string, list: readonly T[]): T => {
  const item = list[roll(seed, key, list.length)];
  if (item === undefined) throw new RangeError("liste vide");
  return item;
};

export function buildPersona(seed: string, username: string, locale: "fr" | "en") {
  const t = packText(locale);
  const s = `${seed}:${username.trim().toLowerCase()}`;
  const stat = (k: string): number => 80 + roll(s, k, 16);
  const stats = { power: stat("power"), speed: stat("speed"), charisma: stat("charisma") };
  // Décalage humoristique assumé : une statistique tombe très bas.
  stats[pick(s, "flop", ["power", "speed", "charisma"] as const)] = 5 + roll(s, "low", 15);
  return {
    username: username.trim(), title: pick(s, "title", t.titles), overallScore: 70 + roll(s, "score", 30),
    powerName: pick(s, "powerName", t.powers), tagline: pick(s, "tagline", t.taglines), stats,
  };
}

export function packPages(tier: Tier, answers: boolean): PageType[] {
  const games: PageType[] = Array(tier === "starter" ? 1 : tier === "full" ? 2 : 3).fill("coloring_games");
  const extra: PageType[] = tier === "starter" ? ["bookmark"] : ["postcard", "bookmark"];
  return ["cover", ...games, ...extra, ...(answers ? (["answers"] as const) : [])];
}

const stat = z.number().int().min(1).max(100);
export const packSpecSchema = z.strictObject({
  packId: z.string().regex(/^pk_[0-9a-f]{16}$/),
  schemaVersion: z.literal("pack-1"),
  tier: z.enum(TIERS),
  season: z.enum(SEASONS),
  locale: z.enum(["fr", "en"]),
  seed: z.string().regex(/^sd_[0-9a-f]{16}$/),
  inkMode: z.enum(["color", "eco"]),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  answers: z.boolean(),
  avatar: z.strictObject({ source: z.enum(["roblox", "preset"]), themeId: z.enum(AVATAR_THEMES), modelId: z.string() })
    .refine((a) => modelIds(a.themeId).includes(a.modelId), { message: "Modèle inconnu" }),
  persona: z.strictObject({
    username: z.string().trim().min(1).max(20), title: z.string(), overallScore: stat, powerName: z.string(),
    tagline: z.string(), stats: z.strictObject({ power: stat, speed: stat, charisma: stat }),
  }),
  pages: z.array(z.enum(PAGE_TYPES)).min(1).max(12),
});
export type PackSpec = z.infer<typeof packSpecSchema>;
export type Persona = PackSpec["persona"];

export interface PackInput {
  readonly username: string; readonly seed: string; readonly tier: Tier; readonly season: Season; readonly locale: "fr" | "en";
  readonly inkMode: "color" | "eco"; readonly level: 1 | 2 | 3; readonly answers: boolean; readonly avatar: PackSpec["avatar"];
}
export function buildPack(i: PackInput): PackSpec {
  const { username, ...rest } = i;
  return {
    packId: `pk_${sha256Hex(canonicalJson(i)).slice(0, 16)}`, schemaVersion: "pack-1", ...rest,
    persona: buildPersona(i.seed, username, i.locale), pages: packPages(i.tier, i.answers),
  };
}

export function preflightPack(input: unknown): { passed: boolean; errors: { field: string; code: string }[]; sha256: string | null } {
  const parsed = packSpecSchema.safeParse(input);
  if (!parsed.success) {
    return { passed: false, sha256: null, errors: parsed.error.issues.map((e) => ({ field: e.path.join("."), code: "SCHEMA_INVALID" })) };
  }
  const p = parsed.data;
  const errors: { field: string; code: string }[] = [];
  if (canonicalJson(p.persona) !== canonicalJson(buildPersona(p.seed, p.persona.username, p.locale))) errors.push({ field: "persona", code: "DRAW_MISMATCH" });
  if (canonicalJson(p.pages) !== canonicalJson(packPages(p.tier, p.answers))) errors.push({ field: "pages", code: "PAGES_MISMATCH" });
  return { passed: errors.length === 0, errors, sha256: sha256Hex(canonicalJson(p)) };
}
