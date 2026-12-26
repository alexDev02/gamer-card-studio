import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import en from "../locales/en.json";
import fr from "../locales/fr.json";
import { A4, CARD_BOXES, isInSafeZone, layoutAtelierSheet, layoutBacks, layoutFoldingBox, layoutFronts, layoutTradeSheet, type Rect } from "../pdf-layout";
import { checkImage, checkLocale, preflight, pseudoLocalize } from "../preflight";
import { orderStatusResponseSchema, type DeckSpec, type PlayerDeck } from "../schemas";
import { buildScoreUrl, deriveDeckSeed, drawDeck } from "../seed";

const baseUrl = "https://x.test";
function player(handle: string, variant: "solo" | "duo-second"): PlayerDeck {
  const editionSeed = "sd_0123456789abcdef";
  const deckSeed = deriveDeckSeed({ adapterId: "studio-a", playerRef: handle, editionSeed });
  return {
    handle, avatarSource: "house", avatarRef: "house-01", editionSeed, deckSeed,
    cards: drawDeck("studio-a", deckSeed, variant).cards.map((c) => ({
      ...c, customPunchline: null, allowTranslation: false as const,
      qrTarget: buildScoreUrl({ baseUrl, adapterId: "studio-a", deckSeed, slot: c.slot, lang: "fr", variant }),
    })),
  };
}
const spec = (): DeckSpec => ({
  schemaVersion: "1.2.0", engineVersion: 1, adapterId: "studio-a", locale: "fr-FR",
  scope: { type: "edition", value: "v1" }, primary: player("Alex_FR", "solo"), duo: player("Lea_10", "duo-second"),
});
const codes = (input: unknown): string[] => preflight(input, { baseUrl }).errors.map((e) => e.code);

describe("preflight", () => {
  it("accepte un deck Duo conforme avec un hash stable", () => {
    const result = preflight(spec(), { baseUrl });
    expect(result.errors).toEqual([]);
    expect(result.computedSpecSha256).toBe(preflight(spec(), { baseUrl }).computedSpecSha256);
  });
  it("bloque la triche, le QR, le texte trop long et le schéma", () => {
    const s = spec();
    const card = s.primary.cards[0];
    if (!card) throw new Error("fixture");
    card.stats.ovr = 100;
    card.qrTarget = "https://evil.test/";
    card.customPunchline = "a".repeat(45);
    expect(codes(s)).toEqual(["DRAW_MISMATCH", "QR_MISMATCH", "MAX_LENGTH_EXCEEDED"]);
    expect(codes({ ...spec(), adapterId: "autre" })).toContain("SCHEMA_INVALID");
  });
  it("débordements : FR/EN tiennent avec +15 %, un texte trop long échoue", () => {
    expect(pseudoLocalize("a".repeat(20))).toHaveLength(23);
    expect(checkLocale(fr)).toEqual([]);
    expect(checkLocale(en)).toEqual([]);
    const bad = structuredClone(fr);
    bad.cards.lag_shield.flavor = "a".repeat(45);
    expect(checkLocale(bad).map((e) => e.field)).toEqual(["cards.lag_shield.flavor"]);
  });
  it("DPI et images invalides", () => {
    const img = { ref: "a", mimeType: "image/png", widthPx: 750, heightPx: 1050, placedWidthMm: 63.5, placedHeightMm: 88.9 };
    expect(checkImage(img)).toEqual([]);
    expect(checkImage({ ...img, widthPx: 700 })[0]?.code).toBe("DPI_TOO_LOW");
    expect(checkImage({ ...img, heightPx: 0 })[0]?.code).toBe("INVALID_IMAGE");
  });
});

describe("mise en page", () => {
  it("zones sûres et planches dans la page A4", () => {
    expect(Object.values(CARD_BOXES).every(isInSafeZone)).toBe(true);
    const all: Rect[] = [...layoutFronts(), ...layoutBacks(), ...layoutTradeSheet(), ...layoutAtelierSheet(), layoutFoldingBox().bounds];
    for (const r of all) {
      expect(r.x).toBeGreaterThanOrEqual(5);
      expect(r.y).toBeGreaterThanOrEqual(5);
      expect(r.x + r.width).toBeLessThanOrEqual(A4.width - 5);
      expect(r.y + r.height).toBeLessThanOrEqual(A4.height - 5);
    }
    expect(layoutAtelierSheet()).toHaveLength(4);
  });
});

describe("contrats", () => {
  it("un état remboursé ne porte aucun lien", () => {
    const base = { sessionId: "cs_x", seed: "s", locale: "fr-FR", offerTier: "v1_pdf", status: "refunded" };
    expect(orderStatusResponseSchema.safeParse(base).success).toBe(true);
    expect(orderStatusResponseSchema.safeParse({ ...base, download: {} }).success).toBe(false);
  });
  it("parité des clés fr/en", () => {
    const keys = (o: object, p = ""): string[] =>
      Object.entries(o).flatMap(([k, v]) => (typeof v === "object" && v ? keys(v, `${p}${k}.`) : [p + k])).sort();
    expect(keys(en)).toEqual(keys(fr));
    expect(Object.keys(fr.cards)).toHaveLength(15);
    expect(Object.keys(fr.trade.rules)).toHaveLength(6);
  });
  it("aucune marque interdite dans le package", () => {
    const banned = ["bl", "ox"].join("");
    const walk = (dir: string): string[] => readdirSync(dir).filter((n) => n !== "node_modules").flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? walk(p) : [p];
    });
    for (const file of walk(fileURLToPath(new URL("..", import.meta.url)))) {
      expect(`${file}\n${readFileSync(file, "utf8")}`.toLowerCase(), file).not.toContain(banned);
    }
  });
});
