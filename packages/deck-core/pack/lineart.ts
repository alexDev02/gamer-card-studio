import UPNG from "upng-js";

/** Traits noirs sur blanc, sans aplats gris : contours de la silhouette et des changements de teinte. */
export function toLineArt(png: Uint8Array): Uint8Array {
  const img = UPNG.decode(png.slice().buffer as ArrayBuffer);
  const rgba = new Uint8Array(UPNG.toRGBA8(img)[0] as ArrayBuffer);
  const { width: w, height: h } = img;
  if (w * h > 1_200_000) throw new RangeError("image trop grande");
  // Fond transparent ramené au blanc.
  const channel = (i: number, c: number): number => {
    const a = (rgba[i * 4 + 3] ?? 0) / 255;
    return (rgba[i * 4 + c] ?? 0) * a + 255 * (1 - a);
  };
  const edge = new Uint8Array(w * h);
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const i = y * w + x;
    for (const j of [i + 1, i + w]) {
      let diff = Math.abs((rgba[i * 4 + 3] ?? 0) - (rgba[j * 4 + 3] ?? 0));
      for (let c = 0; c < 3; c++) diff = Math.max(diff, Math.abs(channel(i, c) - channel(j, c)));
      if (diff > 28) edge[i] = 1;
    }
  }
  const out = new Uint8Array(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (edge[i] || edge[i - 1] || edge[i - w]) out.set([0, 0, 0], i * 4);
  }
  return new Uint8Array(UPNG.encode([out.buffer as ArrayBuffer], w, h, 0));
}
