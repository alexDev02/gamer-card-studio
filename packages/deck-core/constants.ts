/** ENGINE_VERSION = 1 est figé : des cartes imprimées en dépendent (voir tests « golden »). */
export const ENGINE_VERSION = 1;
export const ADAPTER_IDS = ["studio-a"] as const;
export const SCOPE = { type: "edition", value: "v1" } as const;
export const RARITY_CODES = ["T1", "T2", "T3", "T4", "T5"] as const;
export const DECK_VARIANTS = ["solo", "duo-second"] as const;
/** [P] Catalogue provisoire d'avatars maison. */
export const HOUSE_AVATARS = ["house-01", "house-02", "house-03", "house-04", "house-05", "house-06"] as const;

export type AdapterId = (typeof ADAPTER_IDS)[number];
export type RarityCode = (typeof RARITY_CODES)[number];
export type DeckVariant = (typeof DECK_VARIANTS)[number];

export const OVR_RANGES: Readonly<Record<RarityCode, readonly [number, number]>> = {
  T1: [55, 66], T2: [67, 77], T3: [78, 87], T4: [88, 94], T5: [95, 99],
};
export const STAT_SPREAD = 6;

type Weights = readonly (readonly [RarityCode, number])[];
export const HERO_WEIGHTS: Weights = [["T3", 60], ["T4", 40]];
export const GAG_WEIGHTS: Weights = [["T1", 50], ["T2", 35], ["T3", 15]];

export const GAG_POOL = ["lag_shield", "patch_notes", "hitbox_mythique", "camera_folle", "respawn_express"] as const;
export const HERO_POOL = ["clean_hand", "carry_silencieux", "architecte_chaos", "sang_froid", "regulier_t4"] as const;
export const WILDCARD_POOL = ["golden_ticket", "regle_maison", "revanche_totale", "seed_maitre"] as const;
export const DUO_WILDCARD = "synergie_fratrie";
export const TRADE_RULES = ["express_swap", "veto", "rematch_1v1", "wildcard_tax", "force_scan", "sibling_token"] as const;

export const PALETTE: Readonly<Record<RarityCode, { readonly primary: string; readonly secondary: string }>> = {
  T1: { primary: "#64748B", secondary: "#CBD5E1" },
  T2: { primary: "#2563EB", secondary: "#38BDF8" },
  T3: { primary: "#7C3AED", secondary: "#C084FC" },
  T4: { primary: "#D97706", secondary: "#FDE68A" },
  T5: { primary: "#EC4899", secondary: "#06B6D4" },
};
