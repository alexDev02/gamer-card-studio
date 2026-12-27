import type { AvatarTheme, GameMode } from "./catalog";
import type { DeckVariant } from "./constants";
import { deriveHybridSeed, drawHybridDeck } from "./hybrid";
import type { PlayerDeck } from "./schemas";
import { buildScoreUrl } from "./seed";

export interface PlayerInput {
  readonly handle: string; readonly editionSeed: string; readonly gameMode: GameMode; readonly variant: DeckVariant;
  readonly avatarSource: "roblox" | "preset"; readonly avatarThemeId: AvatarTheme; readonly avatarModelId: string;
  readonly bonus: number; readonly baseUrl: string; readonly lang: "fr" | "en";
}
export function buildPlayer(p: PlayerInput): PlayerDeck {
  const deckSeed = deriveHybridSeed("studio-a", p.handle, p.gameMode, p.editionSeed);
  return {
    handle: p.handle.trim(), avatarSource: p.avatarSource, avatarThemeId: p.avatarThemeId, avatarModelId: p.avatarModelId,
    bonus: p.bonus, editionSeed: p.editionSeed, deckSeed,
    cards: drawHybridDeck("studio-a", deckSeed, p.gameMode, p.variant, p.bonus).cards.map((c) => ({
      ...c, customPunchline: null, allowTranslation: false,
      qrTarget: buildScoreUrl({ baseUrl: p.baseUrl, adapterId: "studio-a", deckSeed, slot: c.slot, lang: p.lang,
        variant: p.variant, gameMode: p.gameMode, bonus: p.bonus }),
    })),
  };
}
