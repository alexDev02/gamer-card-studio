import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { GAG_POOL, OVR_RANGES } from "../constants";
import { buildScoreUrl, createEditionSeed, deriveDeckSeed, drawDeck } from "../seed";
import { sha256Hex } from "../sha256";

const seedOf = (i: number): string => deriveDeckSeed({ adapterId: "studio-a", playerRef: "Alex_FR", editionSeed: `sd_${i}` });

describe("sha256", () => {
  it("concorde avec node:crypto", () => {
    for (const s of ["", "abc", "é€😀", "a".repeat(55), "a".repeat(64), "x".repeat(1000)]) {
      expect(sha256Hex(s)).toBe(createHash("sha256").update(s).digest("hex"));
    }
  });
});

describe("tirage", () => {
  it("même entrée = même deck, pseudo normalisé", () => {
    expect(drawDeck("studio-a", seedOf(1))).toEqual(drawDeck("studio-a", seedOf(1)));
    const other = deriveDeckSeed({ adapterId: "studio-a", playerRef: "  ＡＬＥＸ_fr ", editionSeed: "sd_1" });
    expect(other).toBe(seedOf(1));
    expect(seedOf(2)).not.toBe(seedOf(1));
  });

  it("composition, gags distincts, bornes, pas de Synergie en solo (2000 decks)", () => {
    const seenGags = new Set<string>();
    const seenRarities = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      const { cards } = drawDeck("studio-a", seedOf(i));
      expect(cards.map((c) => c.kind)).toEqual(["hero", "gag", "gag", "gag", "wildcard"]);
      expect(new Set(cards.slice(1, 4).map((c) => c.key)).size).toBe(3);
      expect(cards.some((c) => c.key === "synergie_fratrie")).toBe(false);
      for (const c of cards) {
        const allowed = { hero: ["T3", "T4"], gag: ["T1", "T2", "T3"], wildcard: ["T5"] }[c.kind];
        expect(allowed).toContain(c.rarity);
        const [min, max] = OVR_RANGES[c.rarity];
        expect(c.stats.ovr).toBeGreaterThanOrEqual(min);
        expect(c.stats.ovr).toBeLessThanOrEqual(max);
        for (const v of [c.stats.rig, c.stats.vel, c.stats.aura]) {
          expect(Math.abs(v - c.stats.ovr)).toBeLessThanOrEqual(6);
          expect(v).toBeGreaterThanOrEqual(1);
          expect(v).toBeLessThanOrEqual(100);
        }
        if (c.kind === "gag") seenGags.add(c.key);
        seenRarities.add(`${c.kind}:${c.rarity}`);
      }
    }
    expect(seenGags.size).toBe(GAG_POOL.length);
    expect(seenRarities.size).toBe(6);
  });

  it("Duo : seul le Wildcard change", () => {
    const solo = drawDeck("studio-a", seedOf(3));
    const duo = drawDeck("studio-a", seedOf(3), "duo-second");
    expect(duo.cards[4]?.key).toBe("synergie_fratrie");
    expect(duo.cards.slice(0, 4)).toEqual(solo.cards.slice(0, 4));
  });

  it("golden : le moteur v1 ne doit jamais changer", () => {
    const summary = drawDeck("studio-a", seedOf(0)).cards.map((c) => `${c.key}:${c.rarity}:${Object.values(c.stats).join("/")}`);
    expect([seedOf(0), ...summary]).toMatchInlineSnapshot(`
      [
        "8ed2e4482cba69c037ba48368ca89d76",
        "sang_froid:T3:84/85/85/89",
        "lag_shield:T2:71/66/74/74",
        "hitbox_mythique:T1:60/57/57/64",
        "respawn_express:T2:73/73/71/77",
        "regle_maison:T5:98/100/95/100",
      ]
    `);
  });

  it("editionSeed 64 bits et URL sans pseudo", () => {
    expect(createEditionSeed()).toMatch(/^sd_[0-9a-f]{16}$/);
    const url = buildScoreUrl({ baseUrl: "https://x.test/", adapterId: "studio-a", deckSeed: seedOf(1), slot: 2, lang: "fr" });
    expect(url).toBe(`https://x.test/score?v=1&a=studio-a&s=${seedOf(1)}&c=2&lang=fr`);
    expect(() => drawDeck("studio-a", "nope")).toThrow(RangeError);
  });
});
