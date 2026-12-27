import type { GameMode } from "./catalog";
import type { AdapterId, DeckVariant } from "./constants";
import { drawDeck, normalizePlayerRef, type Deck } from "./seed";
import { sha256Hex } from "./sha256";

export interface Signals { readonly accountAgeYears?: number; readonly badgesCount?: number }
export const MAX_BONUS = 6;
const OFFSETS: Record<GameMode, readonly [number, number, number]> = {
  balanced: [0, 0, 0], obby: [-2, 4, -2], arena: [4, -2, -2], tycoon: [-2, -2, 4],
};
const clampInt = (n: number | undefined, max: number): number =>
  Number.isFinite(n) ? Math.min(max, Math.max(0, Math.floor(n as number))) : 0;

/** +1 par année (max 4) et +1 par tranche de 5 badges (max 2). */
export const signalBonus = (s: Signals = {}): number =>
  clampInt(s.accountAgeYears, 4) + clampInt((s.badgesCount ?? 0) / 5, 2);

export function deriveHybridSeed(adapterId: AdapterId, pseudo: string, gameMode: GameMode, editionSeed: string): string {
  return sha256Hex(JSON.stringify([2, adapterId, normalizePlayerRef(pseudo), gameMode, editionSeed])).slice(0, 32);
}

/** Moteur v2 : rareté et note globale tirées comme en v1 ; le style et le bonus ne touchent que les 3 stats. */
export function drawHybridDeck(adapterId: AdapterId, deckSeed: string, gameMode: GameMode, variant: DeckVariant, bonus: number): Deck {
  const base = drawDeck(adapterId, deckSeed, variant);
  const extra = clampInt(bonus, MAX_BONUS);
  return {
    ...base, engineVersion: 2,
    cards: base.cards.map((card) => {
      const noise = sha256Hex(`${deckSeed}:${card.slot}`);
      const stat = (i: 0 | 1 | 2): number => {
        const jitter = (Number.parseInt(noise.slice(i * 2, i * 2 + 2), 16) % 5) - 2;
        return Math.min(100, Math.max(1, card.stats.ovr + OFFSETS[gameMode][i] + jitter + extra));
      };
      return { ...card, stats: { ovr: card.stats.ovr, rig: stat(0), vel: stat(1), aura: stat(2) } };
    }),
  };
}

export interface HybridInput {
  readonly pseudo: string; readonly editionSeed: string; readonly gameMode: GameMode;
  readonly variant: DeckVariant; readonly signals?: Signals; readonly adapterId?: AdapterId;
}
/** La rareté (« tier ») est tirée au sort : elle fait partie du résultat, pas des entrées. */
export function computeHybridDeckStats(i: HybridInput): Deck {
  const adapterId = i.adapterId ?? "studio-a";
  return drawHybridDeck(adapterId, deriveHybridSeed(adapterId, i.pseudo, i.gameMode, i.editionSeed), i.gameMode, i.variant, signalBonus(i.signals));
}
