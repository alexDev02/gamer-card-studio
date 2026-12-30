import UPNG from "upng-js";

/**
 * Coloriage : traits noirs continus sur blanc, extérieur transparent.
 * Lissage, double seuil (les traits faibles reliés à un trait net sont gardés), aplats sombres réduits, épaississement.
 */
export function toLineArt(png: Uint8Array): Uint8Array {
  const img = UPNG.decode(png.slice().buffer as ArrayBuffer);
  const rgba = new Uint8Array(UPNG.toRGBA8(img)[0] as ArrayBuffer);
  const { width: w, height: h } = img;
  if (w * h > 1_200_000) throw new RangeError("image trop grande");
  const n = w * h;
  const inside = new Uint8Array(n);
  const planes = [0, 1, 2].map((c) => {
    const src = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = (rgba[i * 4 + 3] ?? 0) / 255;
      inside[i] = a > 0.5 ? 1 : 0;
      src[i] = (rgba[i * 4 + c] ?? 0) * a + 255 * (1 - a);
    }
    const out = src.slice();
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += (src[i + dy * w + dx] as number) * (2 - Math.abs(dx)) * (2 - Math.abs(dy));
      out[i] = sum / 16;
    }
    return out;
  });
  const strength = new Float32Array(n);
  for (const p of planes) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const v = (j: number): number => p[j] as number;
    const gx = v(i - w + 1) + 2 * v(i + 1) + v(i + w + 1) - v(i - w - 1) - 2 * v(i - 1) - v(i + w - 1);
    const gy = v(i + w - 1) + 2 * v(i + w) + v(i + w + 1) - v(i - w - 1) - 2 * v(i - w) - v(i - w + 1);
    strength[i] = Math.max(strength[i] as number, Math.hypot(gx, gy) / 4);
  }
  const around = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1];
  const flood = (seed: number, seen: Uint8Array, ok: (j: number) => boolean): number[] => {
    const found = [seed];
    seen[seed] = 1;
    for (let k = 0; k < found.length; k++) for (const d of around) {
      const j = (found[k] as number) + d;
      if (j >= 0 && j < n && !seen[j] && ok(j)) { seen[j] = 1; found.push(j); }
    }
    return found;
  };
  const ink = new Uint8Array(n);
  const seen = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (seen[i] || (strength[i] as number) < 26) continue;
    const line = flood(i, seen, (j) => (strength[j] as number) > 11);
    if (line.length >= 14) for (const j of line) ink[j] = 1;
  }
  // Petits éléments sombres (pupilles, sourcils, bouche) remplis ; grands aplats laissés à colorier.
  const dark = (j: number): boolean => inside[j] === 1 && Math.max(...planes.map((p) => p[j] as number)) < 60;
  const visited = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (visited[i] || !dark(i)) continue;
    const area = flood(i, visited, dark);
    if (area.length < n * 0.008) for (const j of area) ink[j] = 1;
  }
  const thick = ink.slice();
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (ink[i]) for (const d of [1, -1, w, -w]) thick[i + d] = 1;
    else if (inside[i] && (!inside[i - 2] || !inside[i + 2] || !inside[i - 2 * w] || !inside[i + 2 * w])) thick[i] = 1;
  }
  const out = new Uint8Array(n * 4).fill(255);
  for (let i = 0; i < n; i++) {
    if (thick[i]) out.set([0, 0, 0, 255], i * 4);
    else if (!inside[i]) out[i * 4 + 3] = 0;
  }
  return new Uint8Array(UPNG.encode([out.buffer as ArrayBuffer], w, h, 0));
}
