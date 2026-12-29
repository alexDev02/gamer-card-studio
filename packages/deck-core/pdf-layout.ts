/** Géométrie en millimètres, origine en haut à gauche. */
export interface Rect { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

export const CARD = { width: 63.5, height: 88.9, bleed: 3, safe: 3, minDpi: 300 } as const;
export const A4 = { width: 210, height: 297 } as const;

/** Zones de texte et d'illustration, relatives au format fini (hors fond perdu). */
export const CARD_BOXES = {
  header: { x: 4, y: 4, width: 55.5, height: 7 },
  art: { x: 4, y: 13, width: 55.5, height: 42 },
  title: { x: 4, y: 57, width: 55.5, height: 7 },
  ability: { x: 4, y: 65, width: 55.5, height: 6 },
  flavor: { x: 4, y: 72, width: 55.5, height: 9 },
  stats: { x: 4, y: 81.5, width: 55.5, height: 3.4 },
} as const satisfies Record<string, Rect>;

export function isInSafeZone(r: Rect): boolean {
  return r.x >= CARD.safe && r.y >= CARD.safe
    && r.x + r.width <= CARD.width - CARD.safe && r.y + r.height <= CARD.height - CARD.safe;
}

/** Grille centrée sur A4 portrait ; chaque case inclut le fond perdu. */
function grid(count: number, cols: number, rows: number): Rect[] {
  const width = CARD.width + 2 * CARD.bleed;
  const height = CARD.height + 2 * CARD.bleed;
  const left = (A4.width - cols * width) / 2;
  const top = (A4.height - rows * height) / 2;
  return Array.from({ length: count }, (_, i) => ({
    x: left + (i % cols) * width, y: top + Math.floor(i / cols) * height, width, height,
  }));
}

export const layoutFronts = (): Rect[] => grid(5, 2, 3);
/** Versos en miroir horizontal pour un recto-verso « bord long ». */
export const layoutBacks = (): Rect[] => layoutFronts().map((r) => ({ ...r, x: A4.width - r.x - r.width }));
export const layoutTradeSheet = (): Rect[] => grid(6, 2, 3);
export const layoutAtelierSheet = (): Rect[] => grid(4, 2, 2);

export function trimBox(cell: Rect): Rect {
  return { x: cell.x + CARD.bleed, y: cell.y + CARD.bleed, width: CARD.width, height: CARD.height };
}

/** [P] Étui 5 cartes : jeu de 1 mm, profondeur 4 mm, patte de collage et rabats. À valider sur prototype. */
export function layoutFoldingBox(): { readonly panels: readonly (Rect & { readonly id: string })[]; readonly bounds: Rect } {
  const w = CARD.width + 1, h = CARD.height + 1, d = 4, glue = 10, tuck = 12;
  const x = (A4.width - (2 * w + 2 * d + glue)) / 2;
  const y = 40, body = y + d + tuck;
  const panel = (id: string, px: number, py: number, width: number, height: number) => ({ id, x: px, y: py, width, height });
  const panels = [
    panel("glue", x, body, glue, h),
    panel("back", x + glue, body, w, h),
    panel("side-left", x + glue + w, body, d, h),
    panel("front", x + glue + w + d, body, w, h),
    panel("side-right", x + glue + 2 * w + d, body, d, h),
    panel("top", x + glue, body - d, w, d),
    panel("top-tuck", x + glue, y, w, tuck),
    panel("bottom", x + glue, body + h, w, d),
    panel("bottom-tuck", x + glue, body + h + d, w, tuck),
  ];
  return { panels, bounds: { x, y, width: 2 * w + 2 * d + glue, height: h + 2 * (d + tuck) } };
}
