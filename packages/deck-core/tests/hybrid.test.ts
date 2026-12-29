import { describe, expect, it } from "vitest";
import { AVATAR_THEMES, avatarShapes, GAME_MODES, modelIds } from "../catalog";
import { computeHybridDeckStats, signalBonus } from "../hybrid";
import fr from "../locales/fr.json";

const input = { pseudo: "Alex", editionSeed: "sd_0123456789abcdef", gameMode: "balanced", variant: "solo" } as const;

describe("catalogue", () => {
  it("20 modèles distincts et nommés", () => {
    const all = AVATAR_THEMES.flatMap((t) => modelIds(t).map((id) => ({ t, id })));
    expect(all).toHaveLength(20);
    expect(new Set(all.map(({ t, id }) => JSON.stringify(avatarShapes(t, id)))).size).toBe(20);
    for (const { id } of all) expect(fr.models[id as keyof typeof fr.models]).toBeTruthy();
    expect(fr.modes.balanced).toBe("Aucun / Polyvalent");
  });
});

describe("moteur v2", () => {
  it("déterministe, Polyvalent neutre, bonus bornés", () => {
    expect(computeHybridDeckStats(input)).toEqual(computeHybridDeckStats(input));
    expect(signalBonus({ accountAgeYears: 40, badgesCount: 900 })).toBe(6);
    expect(signalBonus({ accountAgeYears: -3, badgesCount: 4 })).toBe(0);
    for (let i = 0; i < 300; i++) for (const gameMode of GAME_MODES) {
      const deck = computeHybridDeckStats({ ...input, pseudo: `p${i}`, gameMode });
      for (const { stats } of deck.cards) for (const v of [stats.rig, stats.vel, stats.aura]) {
        expect(v).toBeLessThanOrEqual(100);
        if (gameMode === "balanced") expect(Math.abs(v - stats.ovr)).toBeLessThanOrEqual(2);
      }
    }
  });
});
