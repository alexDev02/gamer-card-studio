import {
  DUO_WILDCARD, ENGINE_VERSION, GAG_POOL, GAG_WEIGHTS, HERO_POOL, HERO_WEIGHTS,
  OVR_RANGES, SCOPE, STAT_SPREAD, WILDCARD_POOL,
  type AdapterId, type DeckVariant, type RarityCode,
} from "./constants";
import { sha256Hex } from "./sha256";

export type CardKind = "hero" | "gag" | "wildcard";
export interface CardStats { readonly ovr: number; readonly rig: number; readonly vel: number; readonly aura: number }
export interface Card {
  readonly slot: number;
  readonly kind: CardKind;
  readonly key: string;
  readonly code: string;
  readonly rarity: RarityCode;
  readonly stats: CardStats;
}
export interface Deck {
  readonly engineVersion: number;
  readonly adapterId: AdapterId;
  readonly deckSeed: string;
  readonly variant: DeckVariant;
  readonly cards: readonly Card[];
}
export interface DeckSeedInput {
  readonly adapterId: AdapterId;
  readonly playerRef: string;
  readonly editionSeed: string;
  readonly scopeType?: string;
  readonly scopeValue?: string;
}

export function normalizePlayerRef(handle: string): string {
  return handle.trim().normalize("NFKC").toLowerCase();
}

export function deriveDeckSeed(input: DeckSeedInput): string {
  const payload = [
    ENGINE_VERSION, input.adapterId, normalizePlayerRef(input.playerRef),
    input.scopeType ?? SCOPE.type, input.scopeValue ?? SCOPE.value, input.editionSeed,
  ];
  return sha256Hex(JSON.stringify(payload)).slice(0, 32);
}

interface RandomSource { getRandomValues(array: Uint8Array): Uint8Array }

/** 64 bits d'aléa cryptographique ; seul point non déterministe du moteur. */
export function createEditionSeed(): string {
  const { crypto } = globalThis as unknown as { crypto: RandomSource };
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return `sd_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** sfc32 : renvoie un tirage d'entiers dans [0, n[. L'ordre des appels fait partie du moteur v1. */
function createRng(deckSeed: string): (n: number) => number {
  let [a = 0, b = 0, c = 0, d = 0] = [0, 8, 16, 24].map((i) => Number.parseInt(deckSeed.slice(i, i + 8), 16) | 0);
  const next = (): number => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (((c << 21) | (c >>> 11)) + t) | 0;
    return (t >>> 0) / 0x100000000;
  };
  for (let i = 0; i < 12; i++) next();
  return (n) => Math.floor(next() * n);
}

function take<T>(pool: T[], rng: (n: number) => number): T {
  const [item] = pool.splice(rng(pool.length), 1);
  if (item === undefined) throw new RangeError("Banque de cartes vide");
  return item;
}

function pickRarity(weights: readonly (readonly [RarityCode, number])[], rng: (n: number) => number): RarityCode {
  let roll = rng(weights.reduce((sum, [, w]) => sum + w, 0));
  for (const [rarity, weight] of weights) {
    if (roll < weight) return rarity;
    roll -= weight;
  }
  throw new RangeError("Pondération invalide");
}

function rollStats(rarity: RarityCode, rng: (n: number) => number): CardStats {
  const [min, max] = OVR_RANGES[rarity];
  const ovr = min + rng(max - min + 1);
  const around = (): number => Math.min(100, Math.max(1, ovr - STAT_SPREAD + rng(2 * STAT_SPREAD + 1)));
  return { ovr, rig: around(), vel: around(), aura: around() };
}

/**
 * Pure et indépendante de la locale.
 * `variant` (extension à la spec) : le 2e deck Duo reçoit « Synergie Fratrie ».
 */
export function drawDeck(adapterId: AdapterId, deckSeed: string, variant: DeckVariant = "solo"): Deck {
  if (!/^[0-9a-f]{32}$/.test(deckSeed)) throw new RangeError("deckSeed invalide");
  const rng = createRng(deckSeed);
  const card = (slot: number, kind: CardKind, key: string, rarity: RarityCode): Card => ({
    slot, kind, key, rarity,
    code: `${kind === "wildcard" ? "WILD" : kind.toUpperCase()}_${key.toUpperCase()}`,
    stats: rollStats(rarity, rng),
  });
  const gags: string[] = [...GAG_POOL];
  const cards: Card[] = [card(1, "hero", take<string>([...HERO_POOL], rng), pickRarity(HERO_WEIGHTS, rng))];
  for (const slot of [2, 3, 4]) cards.push(card(slot, "gag", take(gags, rng), pickRarity(GAG_WEIGHTS, rng)));
  const wild = take<string>([...WILDCARD_POOL], rng);
  cards.push(card(5, "wildcard", variant === "duo-second" ? DUO_WILDCARD : wild, "T5"));
  return { engineVersion: ENGINE_VERSION, adapterId, deckSeed, variant, cards };
}

export interface ScoreUrlInput {
  readonly baseUrl: string;
  readonly adapterId: AdapterId;
  readonly deckSeed: string;
  readonly slot: number;
  readonly lang: "fr" | "en";
  readonly variant?: DeckVariant;
  /** Présent = lien v2. */
  readonly gameMode?: string;
  readonly bonus?: number;
}

/** Aucun pseudo dans l'URL. `d=2` identifie le 2e deck Duo. */
export function buildScoreUrl(u: ScoreUrlInput): string {
  const base = u.baseUrl.replace(/\/+$/, "");
  const duo = u.variant === "duo-second" ? "&d=2" : "";
  const v2 = u.gameMode === undefined ? "" : `&m=${u.gameMode}&b=${u.bonus ?? 0}`;
  return `${base}/score?v=${v2 ? 2 : ENGINE_VERSION}&a=${u.adapterId}&s=${u.deckSeed}&c=${u.slot}${v2}&lang=${u.lang}${duo}`;
}
