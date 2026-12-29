import { TRADE_RULES } from "./constants";
import en from "./locales/en.json";
import fr from "./locales/fr.json";
import { CARD } from "./pdf-layout";
import { deckSpecSchema, PUNCHLINE_MAX, type DeckSpec, type PlayerDeck, type PreflightIssue, type PreflightResult } from "./schemas";
import { deriveHybridSeed, drawHybridDeck } from "./hybrid";
import { buildScoreUrl } from "./seed";
import { sha256Hex } from "./sha256";

export const EXPANSION = 0.15;
/** Capacités en caractères, marge de 15 % incluse. [P] À recalibrer avec les métriques de police (Lot 3). */
export const CAPACITY = { title: 26, ability: 37, flavor: 51, ruleTitle: 26, ruleText: 51 } as const;

export interface ImageAsset {
  readonly ref: string;
  readonly mimeType: string;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly placedWidthMm: number;
  readonly placedHeightMm: number;
}
export interface PreflightOptions { readonly baseUrl: string; readonly images?: readonly ImageAsset[] }

const length = (s: string): number => [...s].length;
export function pseudoLocalize(text: string): string {
  return text + "~".repeat(Math.ceil(length(text) * EXPANSION));
}

function issue(code: string, field: string, message: string): PreflightIssue {
  return { code, field, message };
}

export function checkLocale(dict: typeof fr): PreflightIssue[] {
  const out: PreflightIssue[] = [];
  const check = (text: string, max: number, field: string): void => {
    if (length(pseudoLocalize(text)) > max) out.push(issue("MAX_LENGTH_EXCEEDED", field, `Dépasse ${max} caractères avec la marge`));
  };
  for (const [key, c] of Object.entries(dict.cards)) {
    check(c.title, CAPACITY.title, `cards.${key}.title`);
    check(c.ability, CAPACITY.ability, `cards.${key}.ability`);
    check(c.flavor, CAPACITY.flavor, `cards.${key}.flavor`);
  }
  for (const id of TRADE_RULES) {
    check(dict.trade.rules[id].title, CAPACITY.ruleTitle, `trade.rules.${id}.title`);
    check(dict.trade.rules[id].text, CAPACITY.ruleText, `trade.rules.${id}.text`);
  }
  return out;
}

export function checkImage(img: ImageAsset): PreflightIssue[] {
  const sizes = [img.widthPx, img.heightPx, img.placedWidthMm, img.placedHeightMm];
  if (!["image/png", "image/jpeg"].includes(img.mimeType) || !sizes.every((n) => Number.isFinite(n) && n > 0)) {
    return [issue("INVALID_IMAGE", img.ref, "Image illisible ou format non pris en charge")];
  }
  const dpi = Math.min(img.widthPx / (img.placedWidthMm / 25.4), img.heightPx / (img.placedHeightMm / 25.4));
  return Math.round(dpi) < CARD.minDpi ? [issue("DPI_TOO_LOW", img.ref, `${Math.round(dpi)} DPI < ${CARD.minDpi}`)] : [];
}

/** Recalcule le tirage côté serveur : un client ne peut pas choisir ses cartes. */
function checkPlayer(spec: DeckSpec, player: PlayerDeck, path: "primary" | "duo", baseUrl: string): PreflightIssue[] {
  const out: PreflightIssue[] = [];
  const variant = path === "duo" ? "duo-second" : "solo";
  const deckSeed = deriveHybridSeed(spec.adapterId, player.handle, spec.gameMode, player.editionSeed);
  if (deckSeed !== player.deckSeed) out.push(issue("DRAW_MISMATCH", `${path}.deckSeed`, "Tirage incohérent"));
  const expected = drawHybridDeck(spec.adapterId, deckSeed, spec.gameMode, variant, player.bonus).cards;
  const lang = spec.locale === "fr-FR" ? "fr" : "en";

  player.cards.forEach((card, i) => {
    const field = `${path}.cards[${i}]`;
    const { customPunchline, allowTranslation: _fixed, qrTarget, ...drawn } = card;
    if (canonicalJson(drawn) !== canonicalJson(expected[i])) out.push(issue("DRAW_MISMATCH", field, "Carte différente du tirage"));
    const url = buildScoreUrl({ baseUrl, adapterId: spec.adapterId, deckSeed, slot: i + 1, lang, variant, gameMode: spec.gameMode, bonus: player.bonus });
    if (qrTarget !== url) out.push(issue("QR_MISMATCH", `${field}.qrTarget`, "Cible QR inattendue"));
    if (customPunchline !== null && length(customPunchline) > PUNCHLINE_MAX) {
      out.push(issue("MAX_LENGTH_EXCEEDED", `${field}.customPunchline`, `Maximum ${PUNCHLINE_MAX} caractères`));
    }
  });
  return out;
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v !== null && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v);
}

export function preflight(input: unknown, options: PreflightOptions): PreflightResult {
  const start = Date.now();
  const parsed = deckSpecSchema.safeParse(input);
  const errors: PreflightIssue[] = [];
  let computedSpecSha256: string | null = null;

  if (!parsed.success) {
    errors.push(...parsed.error.issues.map((e) => issue("SCHEMA_INVALID", e.path.join("."), e.message)));
  } else {
    const spec = parsed.data;
    computedSpecSha256 = sha256Hex(canonicalJson(spec));
    errors.push(...checkPlayer(spec, spec.primary, "primary", options.baseUrl));
    if (spec.duo) errors.push(...checkPlayer(spec, spec.duo, "duo", options.baseUrl));
    errors.push(...checkLocale(spec.locale === "fr-FR" ? fr : en));
    errors.push(...(options.images ?? []).flatMap(checkImage));
  }
  return { passed: errors.length === 0, durationMs: Date.now() - start, errors, warnings: [], computedSpecSha256 };
}
