/** Rendu A4 unique, utilisé par l'aperçu web et par le Worker. Unités : mm depuis le haut gauche. */
import { degrees, LineCapStyle, PDFDocument, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import qrcode from "qrcode-generator";
import { avatarShapes } from "../catalog";
import { toLineArt, type LineArt } from "./lineart";
import { makeGames, type Games } from "./games";
import { drawScene, THEMES } from "./scenes";
import { packText, type PackSpec, type PageType } from "./spec";

export class PackRenderError extends Error {
  constructor(readonly stage: string, readonly failedPage: number | null, readonly errorCode: string) { super(errorCode); }
}
export interface RenderOptions { readonly landingUrl: string; readonly avatarPng?: Uint8Array | null; readonly bustPng?: Uint8Array | null; readonly preview?: boolean }

const pt = (mm: number): number => (mm * 72) / 25.4;
const BLACK = rgb(0, 0, 0);
const hex = (v: string) => { const n = Number.parseInt(v.slice(1), 16); return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };

interface Ctx { spec: PackSpec; page: PDFPage; font: PDFFont; bold: PDFFont; photo: PDFImage | null; line: (LineArt & { image: PDFImage }) | null; bust: PDFImage | null; url: string; index: number }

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

/** Coloriage dans le cadre donné, posé en bas, sans recadrage. Traits de 0,9 pt quelle que soit la taille. */
function lineDrawing(c: Ctx, line: LineArt & { image: PDFImage }, x: number, y: number, maxW: number, maxH: number): void {
  const mm = Math.min(maxW / line.width, maxH / line.height);
  const w = line.width * mm, h = line.height * mm;
  const left = x + (maxW - w) / 2, top = y + maxH - h;
  c.page.drawImage(line.image, { x: pt(left), y: pt(297 - top - h), width: pt(w), height: pt(h) });
  const at = { x: pt(left), y: pt(297 - top), scale: pt(mm) };
  c.page.drawSvgPath(line.strokes, { ...at, borderColor: BLACK, borderWidth: 0.9 / at.scale, borderLineCap: LineCapStyle.Round });
  if (line.fills) c.page.drawSvgPath(line.fills, { ...at, color: BLACK, borderWidth: 0 });
}

/** `color` faux = version à colorier. */
function avatar(c: Ctx, x: number, y: number, size: number, color: boolean, bust = false): void {
  if (!color && c.line) { lineDrawing(c, c.line, x, y, size, size); return; }
  const img = color ? (bust ? c.bust ?? c.photo : c.photo) : null;
  if (img) {
    // Ajustement « contain » : jamais de recadrage.
    const k = Math.min(pt(size) / img.width, pt(size) / img.height), w = img.width * k, h = img.height * k;
    c.page.drawImage(img, { x: pt(x) + (pt(size) - w) / 2, y: pt(297 - y - size), width: w, height: h });
    return;
  }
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
function footer(c: Ctx): void {
  text(c, `Kids Play Pack · ${packText(c.spec.locale).ui.notice}`, 12, 287, 8, 150);
  qr(c, 183, 279, 15);
}

/** Texte sur plusieurs lignes ; renvoie l'ordonnée suivante. */
function para(c: Ctx, value: string, x: number, y: number, width: number, size: number, bold = false): number {
  const font = bold ? c.bold : c.font;
  let line = "";
  for (const word of value.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(next, size) > pt(width)) { text(c, line, x, y, size, width, bold); y += size * 0.45; line = word; }
    else line = next;
  }
  text(c, line, x, y, size, width, bold);
  return y + size * 0.45;
}
const sceneIndex = (c: Ctx, index: number): number => c.spec.pages.slice(0, index).filter((p) => p === "coloring_games").length;
const gamesFor = (c: Ctx, index: number): Games => makeGames(c.spec.seed, index, c.spec.level, c.spec.locale);

const PAGES: Partial<Record<PageType, (c: Ctx) => void>> = {
  cover(c) {
    const t = packText(c.spec.locale).ui, p = c.spec.persona;
    text(c, t.brand, 12, 20, 20, 186, true);
    text(c, t.of.replace("{u}", p.username), 12, 31, 26, 186, true);
    rect(c, 35, 38, 140, 140);
    avatar(c, 36, 39, 138, c.spec.inkMode === "color");
    rect(c, 12, 185, 186, 62);
    text(c, `${p.title.toUpperCase()} · ${t.score.toUpperCase()} ${p.overallScore}`, 17, 195, 17, 176, true);
    text(c, `${t.power_label} : ${p.powerName} — « ${p.tagline} »`, 17, 204, 12, 176);
    [[t.power, p.stats.power], [t.speed, p.stats.speed], [t.aura, p.stats.aura]].forEach(([k, v], i) => {
      const x = 17 + i * 60;
      rect(c, x, 210, 56, 31);
      text(c, String(k).toUpperCase(), x + 4, 218, 11, 48);
      text(c, String(v), x + 4, 235, 30, 48, true);
    });
    text(c, `${t.name} : ______________________      ${t.date} : ______________`, 12, 258, 12, 186);
    text(c, `${t.edition} :`, 12, 270, 12, 25, true);
    const season = ["standard", "holidays", "halloween", "christmas"].indexOf(c.spec.season);
    t.editions.forEach((e, i) => {
      const x = 38 + i * 40;
      rect(c, x, 266, 4.5, 4.5);
      if (i === season) path(c, "M0 2L2 4L5 0", x, 266.4);
      text(c, e, x + 6.5, 270, 11, 30);
    });
    footer(c);
  },
  tracker(c) {
    const t = packText(c.spec.locale), u = t.ui;
    text(c, u.trackTitle, 12, 19, 20, 186, true);
    para(c, u.trackDesc, 12, 27, 186, 10);
    const rows: [string, string, string][] = [];
    c.spec.pages.forEach((type, index) => {
      if (type !== "coloring_games") return;
      const n = sceneIndex(c, index), [, joke, kind] = t.scenes[n] ?? ["", "", "math"];
      rows.push([`Page ${index + 1} — ${u.coloring.replace("{n}", String(n + 1))} (${u.theme.replace("{t}", t.themes[n] ?? "")})`,
        `${t.kinds[kind as "math"]} : ${joke}`, "____ / 3"]);
    });
    for (const [type, label, challenge] of [["postcard", u.postActivity, u.postChallenge], ["bookmark", u.markActivity, u.markChallenge]] as const) {
      const at = c.spec.pages.indexOf(type);
      if (at >= 0) rows.push([`Page ${at + 1} — ${label}`, challenge, `${u.done} [  ]`]);
    }
    if (c.spec.tier !== "starter") rows.push([u.bonusActivity, u.bonusChallenge, "___ / ___"]);
    const X = [12, 24, 92, 170];
    u.cols.forEach((h, i) => text(c, h, (X[i] ?? 0) + 1, 41, 9.5, 60, true));
    rows.forEach(([activity, challenge, score], i) => {
      const y = 44 + i * 16;
      rect(c, 12, y, 186, 16);
      rect(c, 15.5, y + 5.5, 5, 5);
      para(c, activity, 25, y + 6.5, 64, 9, true);
      para(c, challenge, 93, y + 6.5, 74, 9);
      text(c, score, 172, y + 10, 10, 24);
    });
    const top = 215;
    rect(c, 12, top, 91, 55);
    rect(c, 107, top, 91, 55);
    text(c, u.missionTitle, 17, top + 9, 13, 80, true);
    para(c, u.missionText.replace("{u}", c.spec.persona.username), 17, top + 17, 82, 10);
    text(c, u.parentTitle, 112, top + 9, 13, 80, true);
    u.parentLines.reduce((y, line) => para(c, `• ${line}`, 112, y, 82, 10) + 1, top + 17);
    footer(c);
  },
  coloring_games(c) {
    const t = packText(c.spec.locale), u = t.ui;
    const n = sceneIndex(c, c.index), [title, joke, kind] = t.scenes[n] ?? ["", "", "math"];
    para(c, title ?? "", 12, 20, 100, 17, true);
    para(c, `${joke} · ${u.colour}`, 12, 37, 100, 10);
    rect(c, 118, 8, 80, 39);
    text(c, `${u.challenge} : ${t.kinds[kind as "math"]}`, 122, 15, 10.5, 72, true);
    gamesFor(c, c.index)[kind as keyof Games].forEach((e, i) => {
      const q = kind === "math" ? `${e.question} = ____` : kind === "language" ? `${e.question} : ____________` : e.question;
      text(c, `${i + 1}.  ${q}`, 122, 24 + i * 8, 11.5, 72);
    });
    drawScene(c.page, THEMES[n] ?? "music", c.spec.season);
    // Personnage en grand : environ 70 % de la hauteur de page.
    if (c.line) lineDrawing(c, c.line, 30, 66, 150, 208);
    else avatar(c, 25, 108, 160, false);
    footer(c);
  },
  postcard(c) {
    const t = packText(c.spec.locale).ui, p = c.spec.persona;
    text(c, t.post, 12, 20, 22, 186, true);
    para(c, t.stepsPost.join(" "), 12, 29, 186, 10);
    rect(c, 20, 42, 170, 125, true);
    avatar(c, 24, 48, 82, c.spec.inkMode === "color", true);
    text(c, `${p.title} · ${t.score} ${p.overallScore}`, 25, 140, 11, 80, true);
    text(c, p.username, 25, 148, 12, 80);
    rect(c, 164, 48, 20, 24);
    text(c, t.stamp, 167, 61, 9, 15);
    text(c, t.dear, 112, 66, 14, 45, true);
    [78, 87, 96].forEach((y) => path(c, "M0 0H72", 112, y));
    text(c, t.address, 112, 108, 10, 60);
    [116, 125, 134].forEach((y) => path(c, "M0 0H72", 112, y));
    text(c, "Kids Play Pack", 112, 157, 11, 45, true);
    qr(c, 170, 148, 14);
    footer(c);
  },
  bookmark(c) {
    const t = packText(c.spec.locale).ui, p = c.spec.persona;
    text(c, t.mark, 12, 20, 22, 186, true);
    para(c, t.stepsMark.join(" "), 12, 29, 186, 10);
    rect(c, 74, 40, 62, 232, true);
    avatar(c, 77, 44, 56, c.spec.inkMode === "color", true);
    text(c, p.username, 79, 112, 16, 52, true);
    let y = para(c, `${p.title} · ${t.score} ${p.overallScore}`, 79, 122, 52, 11, true);
    y = para(c, `« ${p.tagline} »`, 79, y + 4, 52, 11);
    [[t.power, p.stats.power], [t.speed, p.stats.speed], [t.aura, p.stats.aura]].forEach(([k, v], i) => text(c, `${k} ${v}`, 79, y + 8 + i * 8, 12, 52, true));
    for (const x of [88, 105, 122]) path(c, "M0 -6L2 -2L6 -2L3 1L4 5L0 3L-4 5L-3 1L-6 -2L-2 -2Z", x, 222);
    qr(c, 97, 238, 16);
    text(c, "Kids Play Pack", 90, 264, 10, 40, true);
    footer(c);
  },
  answers(c) {
    const t = packText(c.spec.locale);
    text(c, t.ui.answers, 12, 20, 22, 186, true);
    let y = 34;
    c.spec.pages.forEach((type, index) => {
      if (type !== "coloring_games") return;
      const n = sceneIndex(c, index), kind = (t.scenes[n]?.[2] ?? "math") as keyof Games;
      text(c, `Page ${index + 1} — ${t.themes[n]}`, 12, y, 12, 186, true);
      text(c, gamesFor(c, index)[kind].map((e, i) => `${i + 1}. ${e.answer}`).join("     "), 16, y + 8, 11, 180);
      y += 22;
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
    let photo: PDFImage | null = null;
    let line: Ctx["line"] = null;
    let bust: PDFImage | null = null;
    if (spec.avatar.source === "roblox" && options.bustPng) bust = await doc.embedPng(options.bustPng);
    if (spec.avatar.source === "roblox" && options.avatarPng) {
      photo = await doc.embedPng(options.avatarPng);
      stage = "lineart";
      const art = toLineArt(options.avatarPng);
      line = { ...art, image: await doc.embedPng(art.mask) };
    }
    const all = spec.pages.map((type, index) => ({ type, index }));
    // Aperçu : couverture, carnet, un coloriage et le marque-page.
    const shown = options.preview ? all.filter((p, i) => ["cover", "tracker", "coloring_games", "bookmark"].includes(p.type) && all.findIndex((q) => q.type === p.type) === i) : all;
    for (const { type, index } of shown) {
      stage = `page:${type}`;
      failedPage = index + 1;
      const draw = PAGES[type];
      if (!draw) throw new PackRenderError(stage, failedPage, "PAGE_NOT_AVAILABLE");
      const page = doc.addPage([pt(210), pt(297)]);
      draw({ spec, page, font, bold, photo, line, bust, url: options.landingUrl, index });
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
