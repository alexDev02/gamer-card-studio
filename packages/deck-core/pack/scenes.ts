/** Décors originaux au trait, en mm (page A4, origine en haut à gauche). */
import { degrees, rgb, type PDFPage } from "pdf-lib";

export const THEMES = ["music", "gaming", "space", "construction", "exploration", "sport", "science"] as const;
export type SceneTheme = (typeof THEMES)[number];

const PT = 72 / 25.4;
const circle = (r: number, cx = 0, cy = 0): string => `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;
const box = (x: number, y: number, w: number, h: number): string => `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
const STAR = "M0-10L3-3L10-3L4 2L6 9L0 5L-6 9L-4 2L-10-3L-3-3Z";

const G: Record<string, readonly string[]> = {
  star: [STAR],
  note: [circle(4, -3, 8), "M1 8V-12Q9-9 9 0Q6-5 1-6Z"],
  notes: [circle(3.5, -8, 8), circle(3.5, 8, 5), "M-4.5 8V-8L11.5-11V5H9V-6L-2-4V8Z"],
  phones: ["M-14 4V-2A14 14 0 0 1 14-2V4H10V-2A10 10 0 0 0-10-2V4Z", box(-17, 2, 8, 13), box(9, 2, 8, 13)],
  speaker: [box(-10, -16, 20, 32), circle(3, 0, -9), circle(7, 0, 5), circle(3, 0, 5)],
  mic: [circle(6, 0, -10), "M-2-4H2L1.5 16H-1.5Z", "M-8 16H8V19H-8Z"],
  screen: [box(-18, -13, 36, 24), box(-15, -10, 30, 18), "M-4 11H4L6 17H-6Z", "M-8-4L2 0L-8 4Z"],
  pad: ["M-15-7H15Q20-7 20 4Q19 13 13 11L8 5H-8L-13 11Q-19 13-20 4Q-20-7-15-7Z", "M-12-1H-9V-4H-6V-1H-3V2H-6V5H-9V2H-12Z", circle(2.2, 9, -2), circle(2.2, 13, 3)],
  cube: ["M0-11L11-5L0 1L-11-5Z", "M-11-5L0 1V13L-11 7Z", "M11-5L0 1V13L11 7Z"],
  heart: ["M0 9C-16-2-8-14 0-5C8-14 16-2 0 9Z"],
  coin: [circle(8), circle(5), box(-1.2, -3, 2.4, 6)],
  trophy: ["M-10-12H10Q10 3 0 4Q-10 3-10-12Z", "M-10-9H-15Q-15 0-8 0M10-9H15Q15 0 8 0", "M-2 4H2V10H-2Z", box(-8, 10, 16, 4)],
  alien: ["M-10-8H10V4H6V10H3V4H-3V10H-6V4H-10Z", box(-6, -4, 4, 4), box(2, -4, 4, 4)],
  planet: [circle(11), "M-18 4Q0 14 18-6Q14-10 10-7Q14-5 12-2Q0 8-12 5Q-14 3-10 1Q-18 0-18 4Z", circle(2.5, -3, -4)],
  rocket: ["M0-20Q10-8 7 10H-7Q-10-8 0-20Z", circle(3.5, 0, -6), "M-7 2L-14 14L-7 10Z", "M7 2L14 14L7 10Z", "M-4 10Q0 24 4 10Z"],
  moon: [circle(14), circle(4, -4, -3), circle(2.5, 6, 3), circle(2, -2, 7)],
  ufo: ["M-8-2Q0-14 8-2Z", "M-18 3Q0-8 18 3Q0 12-18 3Z", circle(1.5, -8, 3), circle(1.5, 0, 4), circle(1.5, 8, 3), "M-7 9L-12 18M7 9L12 18"],
  bricks: [box(-18, -9, 12, 6), box(-6, -9, 12, 6), box(6, -9, 12, 6), box(-12, -3, 12, 6), box(0, -3, 12, 6), box(-18, 3, 12, 6), box(-6, 3, 12, 6), box(6, 3, 12, 6)],
  crane: [box(-3, -30, 6, 60), "M-3-30L3-20M3-30L-3-20M-3-10L3 0M3-10L-3 0M-3 10L3 20", box(-14, -36, 46, 6), "M26-30V-16", box(20, -16, 12, 8), box(-9, 30, 18, 5)],
  cone: ["M-3-12H3L9 10H-9Z", "M-5-4H5L6.5 1H-6.5Z", box(-12, 10, 24, 4)],
  helmet: ["M-13 4Q-13-12 0-12Q13-12 13 4Z", box(-17, 4, 34, 4), box(-3, -13, 6, 10)],
  gear: ["M-3-13H3L4-9L8-11L12-7L10-3L13-2V4L9 5L11 9L7 12L4 10L3 13H-3L-4 9L-8 11L-12 7L-9 4L-13 3V-3L-9-4L-11-8L-7-11L-4-9Z", circle(4)],
  mountain: ["M-30 18L-6-18L6-2L13-12L30 18Z", "M-12-9L-6-18L1-8L-4-10L-7-6Z"],
  palm: ["M-2 18Q-5 0 1-10L5-9Q1 2 3 18Z", "M3-10Q-12-20-18-6Q-6-12 3-10Z", "M3-10Q8-24 20-16Q9-16 3-10Z", "M3-10Q18-8 17 5Q12-6 3-10Z", circle(2.5, 2, -7)],
  chest: ["M-14-4Q-14-14 0-14Q14-14 14-4Z", box(-14, -4, 28, 16), box(-3, -6, 6, 8), "M-9-4V12M9-4V12"],
  compass: [circle(13), circle(10), "M0-9L3 0H-3Z", "M0 9L-3 0H3Z"],
  map: ["M-15-11L-5-8L5-11L15-8V11L5 8L-5 11L-15 8Z", "M-5-8V11M5-11V8", "M-11 4L-7-3M-2 0L2 3M7-2L11 3M11-2L7 3"],
  key: [circle(6, -9, 0), circle(2.5, -9, 0), "M-3-2H15V6H11V2H8V5H5V2H-3Z"],
  sun: [circle(8), "M0-16V-11M0 11V16M-16 0H-11M11 0H16M-11-11L-8-8M8 8L11 11M11-11L8-8M-8 8L-11 11"],
  medal: ["M-8-16H-2L2-4L-3-3Z", "M8-16H2L-2-4L3-3Z", circle(8, 0, 4), STAR.replace(/-?\d+/g, (n) => String(Number(n) / 2)).replace("M0-5", "M0-1")],
  ball: [circle(11), "M0-5L5-1L3 5H-3L-5-1Z", "M0-5V-11M5-1L10-4M3 5L7 9M-3 5L-7 9M-5-1L-10-4"],
  watch: [circle(12, 0, 3), circle(9, 0, 3), box(-2.5, -15, 5, 6), "M0 3V-4M0 3L5 6"],
  flag: ["M-12-14V18", box(-12, -14, 24, 16), "M-4-14V2M4-14V2M-12-6H12"],
  flask: ["M-3-16H3V-5L12 13Q13 16 9 16H-9Q-13 16-12 13L-3-5Z", "M-8 6Q-3 3 0 6T8 6", circle(1.8, -2, 10), circle(1.2, 3, 12), box(-4.5, -18, 9, 2.5)],
  beaker: ["M-9-13H9V13Q9 16 6 16H-6Q-9 16-9 13Z", "M-9 0Q-4-4 0 0T9 0", "M3-9H9M5-5H9"],
  atom: ["M-16 0A16 6 0 1 0 16 0A16 6 0 1 0-16 0Z", "M-6 0A6 16 0 1 0 6 0A6 16 0 1 0-6 0Z", circle(3)],
  bulb: ["M-5 6Q-11-1-9-8Q-6-15 0-15Q6-15 9-8Q11-1 5 6Z", box(-5, 6, 10, 3), box(-4, 9, 8, 3), "M-4-6L0 0L4-6"],
  bubble: [circle(7), "M-4-1Q-4-4-1-4"],
  pumpkin: ["M0-8C-16-12-16 12 0 11C16 12 16-12 0-8Z", "M0-8V-13H4", "M-7-2L-4-6L-1-2Z", "M1-2L4-6L7-2Z", "M-7 3Q0 9 7 3Z"],
  fir: ["M0-18L10-4H5L13 8H-13L-5-4H-10Z", box(-3, 8, 6, 7)],
};

export function glyph(page: PDFPage, name: string, x: number, y: number, size = 1, angle = 0): void {
  for (const d of G[name] ?? []) {
    const open = !d.includes("Z");
    page.drawSvgPath(d, { x: x * PT, y: (297 - y) * PT, scale: PT * size, rotate: degrees(angle),
      borderColor: rgb(0, 0, 0), borderWidth: 1.1 / (PT * size), ...(open ? {} : { color: rgb(1, 1, 1) }) });
  }
}

/** Trait libre en coordonnées page. */
export function stroke(page: PDFPage, d: string, width = 1.1): void {
  page.drawSvgPath(d, { x: 0, y: 297 * PT, scale: PT, borderColor: rgb(0, 0, 0), borderWidth: width / PT });
}

/** Emplacements autour du personnage (centre laissé libre). */
const SPOTS: readonly (readonly [number, number, number])[] = [
  [30, 70, 0], [72, 64, -12], [116, 68, 10], [178, 72, -8], [28, 118, 14], [180, 120, -14],
  [34, 166, -6], [174, 170, 8], [29, 216, 10], [180, 220, -10], [146, 92, 0], [58, 96, 8],
];
const SETS: Record<SceneTheme, readonly string[]> = {
  music: ["speaker", "notes", "note", "phones", "note", "notes", "mic", "speaker", "note", "notes", "star", "star"],
  gaming: ["screen", "coin", "heart", "trophy", "pad", "cube", "alien", "cube", "coin", "heart", "star", "pad"],
  space: ["planet", "star", "ufo", "moon", "star", "rocket", "planet", "star", "moon", "planet", "star", "star"],
  construction: ["crane", "gear", "helmet", "bricks", "gear", "cube", "cone", "bricks", "helmet", "cone", "cube", "gear"],
  exploration: ["sun", "map", "compass", "palm", "key", "mountain", "palm", "chest", "chest", "mountain", "star", "key"],
  sport: ["trophy", "flag", "watch", "medal", "ball", "watch", "cone", "trophy", "ball", "cone", "star", "medal"],
  science: ["atom", "bulb", "bubble", "atom", "flask", "beaker", "beaker", "flask", "bubble", "flask", "bubble", "bubble"],
};

export function drawScene(page: PDFPage, theme: SceneTheme, season: string): void {
  stroke(page, box(12, 50, 186, 226), 2);
  if (theme === "music") for (let i = 0; i < 5; i++) stroke(page, `M12 ${88 + i * 4}C60 ${60 + i * 4} 100 ${120 + i * 4} 198 ${82 + i * 4}`, 1);
  if (theme === "space") stroke(page, "M12 252Q50 240 90 250T198 246" + circle(5, 40, 262) + circle(8, 160, 262));
  else stroke(page, "M12 250H198");
  if (theme === "gaming" || theme === "construction") for (let x = 12; x <= 198; x += 31) stroke(page, `M${x} 250V276`, 1);
  if (theme === "sport") stroke(page, "M12 259H198M12 268H198M50 250L38 276M104 250L104 276M158 250L170 276", 1.2);
  if (theme === "exploration") stroke(page, "M16 262Q24 256 32 262T48 262T64 262M140 266Q148 260 156 266T172 266T188 266", 1.2);
  if (theme === "science") stroke(page, box(12, 250, 186, 6) + "M28 256V276M182 256V276M12 108H50M160 108H198", 1.5);
  SETS[theme].forEach((name, i) => {
    const [x, y, angle] = SPOTS[i] ?? [105, 100, 0];
    // La grue (haute) et la montagne (large) restent dans le cadre.
    const size = name === "crane" ? 0.7 : name === "mountain" ? 0.6 : i < 10 ? 1.15 : 0.7;
    glyph(page, name, x, name === "crane" ? y + 14 : y, size, ["crane", "screen", "bricks", "speaker"].includes(name) ? 0 : angle);
  });
  const extra = season === "halloween" ? "pumpkin" : season === "christmas" ? "fir" : season === "holidays" ? "sun" : null;
  if (extra) for (const x of [42, 168]) glyph(page, extra, x, 262, 0.8);
}
