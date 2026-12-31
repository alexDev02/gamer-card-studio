import UPNG from "upng-js";

/** Coloriage vectoriel : contours d'un pixel, lissés, tracés à épaisseur constante dans le PDF. */
export interface LineArt {
  readonly width: number;
  readonly height: number;
  /** Silhouette blanche (PNG) : masque le décor placé derrière. */
  readonly mask: Uint8Array;
  readonly strokes: string;
  /** Petits détails noirs pleins (pupilles, sourcils). */
  readonly fills: string;
}

export function toLineArt(png: Uint8Array): LineArt {
  const img = UPNG.decode(png.slice().buffer as ArrayBuffer);
  const src = new Uint8Array(UPNG.toRGBA8(img)[0] as ArrayBuffer);
  if (img.width * img.height > 1_200_000) throw new RangeError("image trop grande");

  // Rognage des marges transparentes : le personnage remplit la page, sans rien couper.
  let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    if ((src[(y * img.width + x) * 4 + 3] as number) > 127) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0) throw new RangeError("image vide");
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  // Agrandissement bilinéaire avant détection : courbes plus douces.
  const k = Math.min(3, 900 / Math.max(cw, ch));
  const w = Math.round(cw * k) + 8, h = Math.round(ch * k) + 8, n = w * h;
  const planes = [0, 1, 2, 3].map(() => new Float32Array(n));
  const at = (x: number, y: number, c: number): number => {
    if (x < 0 || y < 0 || x >= img.width || y >= img.height) return c === 3 ? 0 : 255;
    const i = (y * img.width + x) * 4, a = (src[i + 3] as number) / 255;
    return c === 3 ? (src[i + 3] as number) : (src[i + c] as number) * a + 255 * (1 - a);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = x0 + (x - 4) / k, sy = y0 + (y - 4) / k, ix = Math.floor(sx), iy = Math.floor(sy), fx = sx - ix, fy = sy - iy;
    for (let c = 0; c < 4; c++) {
      (planes[c] as Float32Array)[y * w + x] = (at(ix, iy, c) * (1 - fx) + at(ix + 1, iy, c) * fx) * (1 - fy)
        + (at(ix, iy + 1, c) * (1 - fx) + at(ix + 1, iy + 1, c) * fx) * fy;
    }
  }
  const tmp = new Float32Array(n);
  const blur = (p: Float32Array): void => {
    for (const step of [1, w]) {
      tmp.set(p);
      for (let i = 2 * w; i < n - 2 * w; i++) {
        p[i] = ((tmp[i - 2 * step] as number) + 4 * (tmp[i - step] as number) + 6 * (tmp[i] as number)
          + 4 * (tmp[i + step] as number) + (tmp[i + 2 * step] as number)) / 16;
      }
    }
  };
  planes.forEach(blur);

  // Gradient maximal sur les 4 canaux, puis affinage (maximum local dans le sens du gradient).
  const mag = new Float32Array(n), dir = new Int32Array(n);
  for (const p of planes) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, v = (j: number): number => p[j] as number;
    const gx = v(i - w + 1) + 2 * v(i + 1) + v(i + w + 1) - v(i - w - 1) - 2 * v(i - 1) - v(i + w - 1);
    const gy = v(i + w - 1) + 2 * v(i + w) + v(i + w + 1) - v(i - w - 1) - 2 * v(i - w) - v(i - w + 1);
    const m = Math.hypot(gx, gy) / 4;
    if (m > (mag[i] as number)) {
      mag[i] = m;
      const ax = Math.abs(gx), ay = Math.abs(gy);
      dir[i] = ay < ax * 0.414 ? 1 : ax < ay * 0.414 ? w : (gx > 0) === (gy > 0) ? w + 1 : w - 1;
    }
  }
  const thin = new Float32Array(n);
  for (let i = w; i < n - w; i++) {
    const d = dir[i] as number, m = mag[i] as number;
    if (d && m >= (mag[i + d] as number) && m > (mag[i - d] as number)) thin[i] = m;
  }
  const around = [1, w, -1, -w, w + 1, w - 1, -w - 1, -w + 1];
  const edge = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (edge[i] || (thin[i] as number) < 14) continue;
    const queue = [i];
    edge[i] = 1;
    for (let q = 0; q < queue.length; q++) for (const d of around) {
      const j = (queue[q] as number) + d;
      if (!edge[j] && (thin[j] as number) > 6) { edge[j] = 1; queue.push(j); }
    }
  }

  // Chaînage des pixels, lissage, simplification.
  const used = new Uint8Array(n);
  const walk = (start: number): number[] => {
    const chain: number[] = [];
    for (let cur = start; ;) {
      const next = around.map((d) => cur + d).find((j) => edge[j] && !used[j]);
      if (next === undefined) return chain;
      used[next] = 1;
      chain.push(next);
      cur = next;
    }
  };
  const paths: string[] = [];
  for (let i = 0; i < n; i++) {
    if (!edge[i] || used[i]) continue;
    used[i] = 1;
    const chain = [...walk(i).reverse(), i, ...walk(i)];
    if (chain.length < 9) continue;
    const points = chain.map((_, j) => {
      let sx = 0, sy = 0, c = 0;
      for (let t = Math.max(0, j - 2); t <= Math.min(chain.length - 1, j + 2); t++, c++) {
        sx += (chain[t] as number) % w; sy += Math.floor((chain[t] as number) / w);
      }
      return [sx / c, sy / c] as const;
    });
    const kept = points.filter((_, j) => j % 2 === 0 || j === points.length - 1);
    paths.push("M" + kept.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L"));
  }

  const alpha = planes[3] as Float32Array;
  const dark = (i: number): boolean => (alpha[i] as number) > 127 && [0, 1, 2].every((c) => ((planes[c] as Float32Array)[i] as number) < 70);
  // Détails sombres (pupilles, mèches) remplis ; les masses sombres larges restent à colorier.
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) mask[i] = dark(i) ? 1 : 0;
  const r = Math.max(6, Math.round(h * 0.022));
  const sum = new Int32Array((w + 1) * (h + 1));
  const count = (m: Uint8Array): ((x: number, y: number) => number) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      sum[(y + 1) * (w + 1) + x + 1] = (m[y * w + x] as number) + (sum[y * (w + 1) + x + 1] as number)
        + (sum[(y + 1) * (w + 1) + x] as number) - (sum[y * (w + 1) + x] as number);
    }
    return (x, y) => {
      const a = Math.max(0, x - r), b = Math.min(w, x + r + 1), c = Math.max(0, y - r), d = Math.min(h, y + r + 1);
      return (sum[d * (w + 1) + b] as number) - (sum[c * (w + 1) + b] as number) - (sum[d * (w + 1) + a] as number) + (sum[c * (w + 1) + a] as number);
    };
  };
  const full = (2 * r + 1) ** 2;
  const inDark = count(mask);
  const core = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) core[y * w + x] = inDark(x, y) >= full * 0.97 ? 1 : 0;
  const nearCore = count(core);
  let fills = "";
  for (let y = 0; y < h; y++) {
    const small = (x: number): boolean => mask[y * w + x] === 1 && nearCore(x, y) === 0;
    for (let x = 0; x < w;) {
      if (!small(x)) { x++; continue; }
      let end = x + 1;
      while (end < w && small(end)) end++;
      if (end - x >= 3) fills += `M${x} ${y}h${end - x}v1.3h${x - end}Z`;
      x = end;
    }
  }
  const white = new Uint8Array(n * 4).fill(255);
  for (let i = 0; i < n; i++) if ((alpha[i] as number) <= 127) white[i * 4 + 3] = 0;
  return { width: w, height: h, mask: new Uint8Array(UPNG.encode([white.buffer as ArrayBuffer], w, h, 0)), strokes: paths.join(""), fills };
}
