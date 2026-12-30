import {
  A4, avatarShapes, CARD, CARD_BOXES, layoutAtelierSheet, layoutBacks, layoutFoldingBox, layoutFronts, layoutTradeSheet,
  PALETTE, TRADE_RULES, trimBox, type DeckSpec, type PlayerDeck, type Rect,
} from "@gcs/deck-core";
import en from "@gcs/deck-core/locales/en.json";
import fr from "@gcs/deck-core/locales/fr.json";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import qrcode from "qrcode-generator";
import pdfEn from "./locales/pdf.en.json";
import pdfFr from "./locales/pdf.fr.json";

const pt = (mm: number): number => (mm * 72) / 25.4;
const INK = rgb(0.07, 0.09, 0.13);
const WHITE = rgb(1, 1, 1);
const color = (hex: string): RGB => {
  const n = Number.parseInt(hex.slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

function box(page: PDFPage, r: Rect, fill?: RGB, line?: RGB): void {
  page.drawRectangle({
    x: pt(r.x), y: pt(A4.height - r.y - r.height), width: pt(r.width), height: pt(r.height),
    ...(fill ? { color: fill } : {}), ...(line ? { borderColor: line, borderWidth: 0.6 } : {}),
  });
}

/** Ajuste le corps à la largeur réelle de la police, puis passe à la ligne si nécessaire. */
function write(page: PDFPage, font: PDFFont, text: string, r: Rect, size = 8): void {
  let s = size;
  while (s > 6 && font.widthOfTextAtSize(text, s) > pt(r.width)) s -= 0.25;
  const lines: string[] = [""];
  for (const word of text.split(" ")) {
    const last = lines[lines.length - 1] ?? "";
    const next = last ? `${last} ${word}` : word;
    if (last && font.widthOfTextAtSize(next, s) > pt(r.width)) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  lines.forEach((line, i) => page.drawText(line, { x: pt(r.x), y: pt(A4.height - r.y) - s * (i + 1), size: s, font, color: INK }));
}

function qr(page: PDFPage, url: string, x: number, y: number, size: number): void {
  const code = qrcode(0, "M");
  code.addData(url);
  code.make();
  const n = code.getModuleCount();
  const m = size / n;
  for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) {
    if (code.isDark(row, col)) box(page, { x: x + col * m, y: y + row * m, width: m, height: m }, INK);
  }
}

/** Repères de coupe dans les marges seulement. */
function cropMarks(page: PDFPage, cells: readonly Rect[]): void {
  const left = Math.min(...cells.map((c) => c.x)), top = Math.min(...cells.map((c) => c.y));
  const right = Math.max(...cells.map((c) => c.x + c.width)), bottom = Math.max(...cells.map((c) => c.y + c.height));
  for (const t of cells.map(trimBox)) {
    for (const x of [t.x, t.x + t.width]) for (const y of [top - 4, bottom]) box(page, { x, y, width: 0.2, height: 4 }, INK);
    for (const y of [t.y, t.y + t.height]) for (const x of [left - 4, right]) box(page, { x, y, width: 4, height: 0.2 }, INK);
  }
}

/** Fond perdu coloré + panneau blanc dans la zone sûre. Renvoie un convertisseur de zones. */
function frame(page: PDFPage, cell: Rect, colors: readonly string[]): (r: Rect) => Rect {
  colors.forEach((c, i) => box(page, { ...cell, y: cell.y + (i * cell.height) / colors.length, height: cell.height / colors.length }, color(c)));
  const t = trimBox(cell);
  box(page, { x: t.x + CARD.safe, y: t.y + CARD.safe, width: t.width - 2 * CARD.safe, height: t.height - 2 * CARD.safe }, WHITE);
  return (r) => ({ ...r, x: t.x + r.x, y: t.y + r.y });
}
const tierColors = (rarity: keyof typeof PALETTE): string[] =>
  rarity === "T5" ? ["#EC4899", "#F59E0B", "#06B6D4"] : [PALETTE[rarity].primary];

export async function buildPdf(spec: DeckSpec, _baseUrl: string, photos: readonly (Uint8Array | null)[] = []): Promise<Uint8Array> {
  const isEn = spec.locale === "en-US";
  const game = isEn ? en : fr;
  const txt = isEn ? pdfEn : pdfFr;
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const newPage = (): PDFPage => doc.addPage([pt(A4.width), pt(A4.height)]);
  const decks: PlayerDeck[] = [spec.primary, ...(spec.duo ? [spec.duo] : [])];

  for (const [index, deck] of decks.entries()) {
    const raw = photos[index];
    const photo = raw ? await doc.embedPng(raw).catch(() => null) : null;
    for (const side of ["front", "back"] as const) {
      const page = newPage();
      const cells = side === "front" ? layoutFronts() : layoutBacks();
      deck.cards.forEach((card, i) => {
        const cell = cells[i];
        if (!cell) return;
        const at = frame(page, cell, tierColors(card.rarity));
        if (side === "back") {
          qr(page, card.qrTarget, at({ ...CARD_BOXES.art, x: 14 }).x, at(CARD_BOXES.art).y, 35.5);
          write(page, bold, "Kids Play Pack", at(CARD_BOXES.title), 12);
          write(page, font, game.legal.independentDisclaimer, at(CARD_BOXES.flavor), 6);
          return;
        }
        const c = game.cards[card.key as keyof typeof game.cards];
        write(page, bold, `${game.rarities[card.rarity]} · ${game.stats.ovr} ${card.stats.ovr}`, at(CARD_BOXES.header));
        box(page, at(CARD_BOXES.art), undefined, color(PALETTE[card.rarity].primary));
        const spot = at({ x: 14.75, y: 14, width: 34, height: 34 });
        if (photo) {
          page.drawImage(photo, { x: pt(spot.x), y: pt(A4.height - spot.y - spot.height), width: pt(spot.width), height: pt(spot.height) });
        } else {
          for (const s of avatarShapes(deck.avatarThemeId, deck.avatarModelId)) {
            page.drawSvgPath(s.d, { x: pt(spot.x), y: pt(A4.height - spot.y), scale: pt(spot.width) / 100, color: color(s.fill), borderWidth: 0 });
          }
        }
        write(page, bold, deck.handle, at({ ...CARD_BOXES.art, y: 49.5, height: 5 }), 10);
        write(page, bold, c.title, at(CARD_BOXES.title), 12);
        write(page, font, c.ability, at(CARD_BOXES.ability));
        write(page, font, card.customPunchline ?? c.flavor, at(CARD_BOXES.flavor));
        write(page, font, `${game.stats.rig} ${card.stats.rig}   ${game.stats.vel} ${card.stats.vel}   ${game.stats.aura} ${card.stats.aura}`, at(CARD_BOXES.stats));
      });
      cropMarks(page, cells.slice(0, deck.cards.length));
    }
  }

  const boxPage = newPage();
  write(boxPage, bold, txt.box, { x: 20, y: 20, width: 170, height: 10 }, 16);
  for (const p of layoutFoldingBox().panels) {
    box(boxPage, p, undefined, INK);
    if (p.id === "front" || p.id === "back") write(boxPage, bold, `Kids Play Pack · ${spec.primary.handle}`, { ...p, x: p.x + 4, y: p.y + 40, width: p.width - 8 }, 11);
  }

  const trade = newPage();
  write(trade, bold, txt.trade, { x: 35, y: 1, width: 140, height: 5 }, 10);
  const wild = spec.primary.cards[4];
  const cells = layoutTradeSheet();
  TRADE_RULES.forEach((id, i) => {
    const cell = cells[i];
    if (!cell || !wild) return;
    const at = frame(trade, cell, [PALETTE.T3.primary]);
    write(trade, bold, game.trade.rules[id].title, at(CARD_BOXES.header), 10);
    write(trade, font, game.trade.rules[id].text, at({ ...CARD_BOXES.header, y: 14 }));
    qr(trade, wild.qrTarget, at(CARD_BOXES.art).x + 10, at(CARD_BOXES.art).y + 8, 35);
  });
  cropMarks(trade, cells);

  const atelier = newPage();
  write(atelier, bold, txt.atelier, { x: 35, y: 30, width: 140, height: 10 }, 16);
  for (const cell of layoutAtelierSheet()) {
    const t = trimBox(cell);
    box(atelier, t, undefined, INK);
    box(atelier, { x: t.x + 4, y: t.y + 13, width: 55.5, height: 52 }, undefined, INK);
    write(atelier, font, `${txt.atelierName} : ______________`, { x: t.x + 4, y: t.y + 5, width: 55.5, height: 6 });
    ["RIG", "VEL", "AURA"].forEach((s, i) => {
      box(atelier, { x: t.x + 4 + i * 19, y: t.y + 72, width: 17, height: 10 }, undefined, INK);
      write(atelier, font, s, { x: t.x + 6 + i * 19, y: t.y + 68, width: 14, height: 4 });
    });
  }

  const guide = newPage();
  write(guide, bold, txt.guideTitle, { x: 25, y: 30, width: 160, height: 10 }, 18);
  txt.guide.forEach((line, i) => write(guide, font, `• ${line}`, { x: 25, y: 50 + i * 14, width: 160, height: 12 }, 11));
  write(guide, font, `${game.legal.independentDisclaimer} ${game.legal.playfulDraw}`, { x: 25, y: 250, width: 160, height: 20 }, 9);
  return doc.save();
}

/** Les polices standard ne couvrent pas les emojis ni les alphabets non latins. */
export async function isPrintable(text: string): Promise<boolean> {
  const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
  try { font.encodeText(text); return true; } catch { return false; }
}
