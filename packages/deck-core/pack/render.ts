/** Rendu A4 unique, utilisé par l'aperçu web et par le Worker. Unités : mm depuis le haut gauche. */
import { degrees, PDFDocument, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import qrcode from "qrcode-generator";
import { avatarShapes } from "../catalog";
import { toLineArt } from "./lineart";
import { makeGames, missionFor } from "./games";
import { packText, type PackSpec, type PageType } from "./spec";

export class PackRenderError extends Error {
  constructor(readonly stage: string, readonly failedPage: number | null, readonly errorCode: string) { super(errorCode); }
}
export interface RenderOptions { readonly landingUrl: string; readonly avatarPng?: Uint8Array | null; readonly preview?: boolean }

const pt = (mm: number): number => (mm * 72) / 25.4;
const BLACK = rgb(0, 0, 0);
const hex = (v: string) => { const n = Number.parseInt(v.slice(1), 16); return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };

interface Ctx { spec: PackSpec; page: PDFPage; font: PDFFont; bold: PDFFont; photo: PDFImage | null; line: PDFImage | null; url: string; index: number }

function text(c: Ctx, value: string, x: number, y: number, size = 11, maxW = 186, bold = false): void {
  const font = bold ? c.bold : c.font;
  let s = size;
  while (s > 6 && font.widthOfTextAtSize(value, s) > pt(maxW)) s -= 0.5;
  c.page.drawText(value, { x: pt(x), y: pt(297 - y), size: s, font, color: BLACK });
}
function rect(c: Ctx, x: number, y: number, w: number, h: number, dashed = false): void {
  c.page.drawRectangle({ x: pt(x), y: pt(297 - y - h), width: pt(w), height: pt(h), borderColor: BLACK, borderWidth: 1,
    ...(dashed ? { borderDashArray: [5, 4] } : {}) });
}
const path = (c: Ctx, d: string, x: number, y: number, scale = 1): void =>
  c.page.drawSvgPath(d, { x: pt(x), y: pt(297 - y), scale: pt(1) * scale, borderColor: BLACK, borderWidth: 1.2 / (pt(1) * scale) });

/** `color` faux = version à colorier. */
function avatar(c: Ctx, x: number, y: number, size: number, color: boolean): void {
  const img = color ? c.photo : c.line;
  if (img) { c.page.drawImage(img, { x: pt(x), y: pt(297 - y - size), width: pt(size), height: pt(size) }); return; }
  for (const s of avatarShapes(c.spec.avatar.themeId, c.spec.avatar.modelId)) {
    c.page.drawSvgPath(s.d, { x: pt(x), y: pt(297 - y), scale: pt(size) / 100,
      color: color ? hex(s.fill) : rgb(1, 1, 1), borderColor: BLACK, borderWidth: color ? 0 : 100 / pt(size) });
  }
}
function qr(c: Ctx, x: number, y: number, size: number): void {
  const code = qrcode(0, "M");
  code.addData(c.url);
  code.make();
  const n = code.getModuleCount(), m = size / n;
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) {
    if (code.isDark(r, k)) c.page.drawRectangle({ x: pt(x + k * m), y: pt(297 - y - (r + 1) * m), width: pt(m), height: pt(m), color: BLACK });
  }
}
function header(c: Ctx, title: string, desc: string, steps: readonly string[]): void {
  const t = packText(c.spec.locale);
  text(c, title, 12, 18, 22, 130, true);
  text(c, desc, 12, 25, 11, 130);
  rect(c, 146, 9, 52, 27);
  text(c, t.ui.how, 149, 15, 10, 46, true);
  steps.forEach((s, i) => text(c, `${i + 1}. ${s}`, 149, 21 + i * 5, 8.5, 47));
}
function footer(c: Ctx): void {
  text(c, `LootDeck · ${packText(c.spec.locale).ui.notice}`, 12, 287, 8, 150);
  qr(c, 182, 270, 16);
}

/** Décors au trait, à colorier. */
function scenery(c: Ctx, top: number): void {
  const s = c.spec.season;
  path(c, "M0 30 Q30 5 60 30 T120 30 T186 25", 12, top);
  if (s === "halloween") for (const x of [30, 160]) { path(c, "M0 10 A10 9 0 1 0 20 10 A10 9 0 1 0 0 10 Z M6 6 L9 10 H3 Z M14 6 L17 10 H11 Z M4 14 L10 17 L16 14", x, top); }
  else if (s === "christmas") for (const x of [30, 160]) path(c, "M10 0 L18 12 H13 L21 22 H-1 L7 12 H2 Z M8 22 V28 H12 V22", x, top);
  else if (s === "holidays") { path(c, "M0 8 A8 8 0 1 0 16 8 A8 8 0 1 0 0 8 Z", 30, top); path(c, "M0 22 L12 0 L24 22 Z M12 0 V26", 155, top); }
  else for (const x of [30, 160]) path(c, "M10 0 L13 7 L20 8 L15 13 L16 20 L10 16 L4 20 L5 13 L0 8 L7 7 Z", x, top);
}

const PAGES: Partial<Record<PageType, (c: Ctx) => void>> = {
  cover(c) {
    const t = packText(c.spec.locale).ui, p = c.spec.persona, color = c.spec.inkMode === "color";
    header(c, t.coverTitle.replace("{u}", p.username), t.coverDesc, t.stepsCover);
    rect(c, 12, 44, 82, 82);
    avatar(c, 13, 45, 80, color);
    text(c, p.title, 102, 52, 18, 96, true);
    text(c, `${t.score} ${p.overallScore}`, 102, 62, 14, 96, true);
    text(c, p.powerName, 102, 74, 13, 96, true);
    text(c, p.tagline, 102, 81, 11, 96);
    [[t.power, p.stats.power], [t.speed, p.stats.speed], [t.charisma, p.stats.charisma]].forEach(([k, v], i) => text(c, `${k} : ${v}`, 102, 94 + i * 8, 13, 96));
    text(c, t.toc, 12, 142, 13, 90, true);
    c.spec.pages.slice(1).forEach((type, i) => {
      const label = { coloring_games: t.games, postcard: t.post, bookmark: t.mark, answers: t.answers }[type as string] ?? type;
      rect(c, 12, 147 + i * 8, 4, 4);
      text(c, `${label} (p. ${i + 2})`, 19, 151 + i * 8, 11, 80);
    });
    [t.name, t.date, t.mission].forEach((label, i) => text(c, `${label} : ________________`, 102, 142 + i * 10, 11, 96));
    text(c, `${t.edition} :`, 102, 175, 11, 30, true);
    t.editions.forEach((e, i) => { rect(c, 102 + i * 24, 179, 4, 4); text(c, e, 107 + i * 24, 183, 9, 18); });
    rect(c, 12, 212, 90, 24);
    text(c, t.day, 16, 219, 12, 82, true);
    text(c, missionFor(c.spec.seed, 0, c.spec.locale), 16, 228, 11, 82);
    rect(c, 108, 212, 90, 24);
    text(c, `${t.count} : ____`, 112, 226, 13, 82);
    text(c, t.parent, 12, 250, 10, 186);
    footer(c);
  },
  coloring_games(c) {
    const t = packText(c.spec.locale).ui;
    const g = makeGames(c.spec.seed, c.index, c.spec.level, c.spec.locale);
    header(c, t.games, t.gamesDesc, t.stepsGames);
    text(c, missionFor(c.spec.seed, c.index, c.spec.locale), 12, 46, 14, 186, true);
    text(c, t.spell, 12, 58, 12, 186, true);
    g.spelling.forEach((e, i) => text(c, `${i + 1}.  ${e.question}`, 16, 67 + i * 9, 13, 120));
    text(c, t.math, 12, 110, 12, 186, true);
    g.math.forEach((e, i) => text(c, `${e.question} = ____`, 16 + (i % 2) * 70, 120 + Math.floor(i / 2) * 11, 14, 60));
    text(c, t.lang, 12, 160, 12, 186, true);
    g.language.forEach((e, i) => text(c, `${e.question} : ______________`, 16, 170 + i * 10, 13, 120));
    avatar(c, 132, 150 + (c.index % 2) * 8, 66, false);
    scenery(c, 228);
    footer(c);
  },
  postcard(c) {
    const t = packText(c.spec.locale).ui, color = c.spec.inkMode === "color";
    header(c, t.post, t.postDesc, t.stepsPost);
    rect(c, 31, 50, 148, 105, true);
    avatar(c, 38, 58, 68, color);
    text(c, c.spec.persona.title, 38, 136, 14, 68, true);
    text(c, `${t.score} ${c.spec.persona.overallScore}`, 38, 144, 11, 68);
    rect(c, 148, 56, 24, 28);
    text(c, t.stamp, 153, 72, 9, 18);
    text(c, t.dear, 112, 96, 13, 60, true);
    [106, 116, 126].forEach((y) => path(c, "M0 0 H60", 112, y));
    text(c, t.to, 112, 138, 9, 60);
    [146, 151].forEach((y) => path(c, "M0 0 H60", 112, y));
    scenery(c, 190);
    footer(c);
  },
  bookmark(c) {
    const t = packText(c.spec.locale).ui, p = c.spec.persona;
    header(c, t.mark, t.markDesc, t.stepsMark);
    rect(c, 80, 44, 50, 200, true);
    avatar(c, 83, 50, 44, c.spec.inkMode === "color");
    text(c, p.username, 85, 108, 14, 40, true);
    text(c, p.title, 85, 118, 11, 40, true);
    text(c, `${t.score} ${p.overallScore}`, 85, 126, 11, 40);
    const words = p.tagline.split(" "), half = Math.ceil(words.length / 2);
    [words.slice(0, half), words.slice(half)].forEach((l, i) => text(c, l.join(" "), 85, 140 + i * 7, 10, 40));
    path(c, "M10 0 L13 7 L20 8 L15 13 L16 20 L10 16 L4 20 L5 13 L0 8 L7 7 Z", 95, 170);
    qr(c, 97, 218, 16);
    footer(c);
  },
  answers(c) {
    const t = packText(c.spec.locale).ui;
    text(c, t.answers, 12, 18, 22, 186, true);
    let y = 34;
    c.spec.pages.forEach((type, index) => {
      if (type !== "coloring_games") return;
      const g = makeGames(c.spec.seed, index, c.spec.level, c.spec.locale);
      text(c, `${t.games} (p. ${index + 1})`, 12, y, 13, 186, true);
      [g.spelling, g.math, g.language].forEach((list, i) => text(c, list.map((e) => e.answer).join("  ·  "), 16, y + 8 + i * 8, 11, 180));
      y += 38;
    });
    footer(c);
  },
};

/** Chaque planche est isolée : un échec indique l'étape, la page et un code, sans donnée personnelle. */
export async function renderPack(spec: PackSpec, options: RenderOptions): Promise<Uint8Array> {
  let stage = "init";
  let failedPage: number | null = null;
  try {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    stage = "avatar";
    let photo: PDFImage | null = null, line: PDFImage | null = null;
    if (spec.avatar.source === "roblox" && options.avatarPng) {
      photo = await doc.embedPng(options.avatarPng);
      stage = "lineart";
      line = await doc.embedPng(toLineArt(options.avatarPng));
    }
    const all = spec.pages.map((type, index) => ({ type, index }));
    // Aperçu : page de garde, une page de jeux et le marque-page seulement.
    const shown = options.preview ? all.filter((p, i) => ["cover", "coloring_games", "bookmark"].includes(p.type) && all.findIndex((q) => q.type === p.type) === i) : all;
    for (const { type, index } of shown) {
      stage = `page:${type}`;
      failedPage = index + 1;
      const draw = PAGES[type];
      if (!draw) throw new PackRenderError(stage, failedPage, "PAGE_NOT_AVAILABLE");
      const page = doc.addPage([pt(210), pt(297)]);
      draw({ spec, page, font, bold, photo, line, url: options.landingUrl, index });
      if (options.preview) page.drawText(packText(spec.locale).ui.preview, { x: pt(40), y: pt(70), size: 90, font: bold, color: BLACK, opacity: 0.12, rotate: degrees(45) });
    }
    stage = "save";
    failedPage = null;
    const bytes = await doc.save();
    return bytes;
  } catch (error) {
    if (error instanceof PackRenderError) throw error;
    const code = error instanceof Error && /encode|WinAnsi/i.test(error.message) ? "UNPRINTABLE_TEXT" : "RENDER_FAILED";
    throw new PackRenderError(stage, failedPage, code);
  }
}
