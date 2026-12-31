import { PDFDocument } from "pdf-lib";
import UPNG from "upng-js";
import { describe, expect, it } from "vitest";
import { buildPack, buildPersona, makeGames, preflightPack, renderPack, SEASONS, TIERS, toLineArt, type PackInput } from "../pack";

const input: PackInput = { username: "petitenzo3", seed: "sd_0123456789abcdef", tier: "full", season: "standard", locale: "fr",
  inkMode: "color", level: 2, answers: true, avatar: { source: "preset", themeId: "sport", modelId: "sport-1" } };

describe("pack", () => {
  it("déterministe, une stat volontairement basse", () => {
    expect(buildPack(input)).toEqual(buildPack(input));
    expect(makeGames(input.seed, 1, 2, "fr")).toEqual(makeGames(input.seed, 1, 2, "fr"));
    expect(makeGames(input.seed, 1, 2, "fr")).not.toEqual(makeGames(input.seed, 2, 2, "fr"));
    expect(Math.min(...Object.values(buildPersona(input.seed, "a", "fr").stats))).toBeLessThan(20);
  });
  it("preflight : accepte le conforme, refuse la persona modifiée", () => {
    const spec = buildPack(input);
    expect(preflightPack(spec).passed).toBe(true);
    expect(preflightPack({ ...spec, persona: { ...spec.persona, overallScore: 100 } }).passed).toBe(false);
    expect(preflightPack({ ...spec, tier: "gold" }).passed).toBe(false);
  });
  it("génère chaque offre, saison et langue", async () => {
    for (const tier of TIERS) for (const season of SEASONS) for (const locale of ["fr", "en"] as const) {
      const spec = buildPack({ ...input, tier, season, locale });
      const pdf = await PDFDocument.load(await renderPack(spec, { landingUrl: "https://x.test/" }));
      expect(pdf.getPageCount()).toBe(spec.pages.length);
    }
  });
  it("trait noir et blanc pur, et erreur localisée", async () => {
    const px = new Uint8Array(16 * 16 * 4);
    for (let i = 0; i < 16 * 8; i++) px.set([200, 40, 40, 255], i * 4);
    const art = toLineArt(new Uint8Array(UPNG.encode([px.buffer], 16, 16, 0)));
    expect(art.strokes.startsWith("M")).toBe(true);
    // Marges transparentes rognées : la forme 16×8 reste plus large que haute.
    expect(art.width).toBeGreaterThan(art.height);
    const bad = buildPack({ ...input, avatar: { source: "roblox", themeId: "sport", modelId: "sport-1" } });
    await expect(renderPack(bad, { landingUrl: "https://x.test/", avatarPng: new Uint8Array([1, 2]) })).rejects.toMatchObject({ stage: "avatar" });
  });
});
