import { packText, roll } from "./spec";

export interface Exercise { readonly question: string; readonly answer: string }
export interface Games { readonly spelling: Exercise[]; readonly math: Exercise[]; readonly language: Exercise[] }

/** Tire `count` éléments distincts. */
function sample<T>(seed: string, key: string, list: readonly T[], count: number): T[] {
  const pool = [...list];
  return Array.from({ length: count }, (_, i) => pool.splice(roll(seed, `${key}${i}`, pool.length), 1)[0] as T);
}

/** Niveau 1 (6-8 ans) : additions/soustractions ; 2 (9-11) : tables ; 3 (12-13) : calculs en deux étapes. */
export function makeGames(seed: string, page: number, level: 1 | 2 | 3, locale: "fr" | "en"): Games {
  const t = packText(locale);
  const s = `${seed}:p${page}`;
  const math = Array.from({ length: 6 }, (_, i): Exercise => {
    const n = (k: string, min: number, max: number): number => min + roll(s, `m${i}${k}`, max - min + 1);
    if (level === 1) {
      const a = n("a", 5, 20), b = n("b", 1, a);
      return i % 2 ? { question: `${a} - ${b}`, answer: String(a - b) } : { question: `${a} + ${b}`, answer: String(a + b) };
    }
    const a = n("a", 2, level === 2 ? 10 : 12), b = n("b", 2, 10), c = n("c", 5, 40);
    return level === 2 ? { question: `${a} × ${b}`, answer: String(a * b) } : { question: `${a} × ${b} + ${c}`, answer: String(a * b + c) };
  });
  return {
    spelling: sample(s, "w", t.words, 4).map((choices) => {
      const at = roll(s, `o${choices[0]}`, choices.length);
      const rotated = [...choices.slice(at), ...choices.slice(0, at)];
      return { question: rotated.join("   /   "), answer: choices[0] ?? "" };
    }),
    math,
    language: sample(s, "v", t.vocab, 4).map(([q, a]) => ({ question: q ?? "", answer: a ?? "" })),
  };
}
/** Décalage par page : deux planches n'ont jamais la même mission. */
export const missionFor = (seed: string, page: number, locale: "fr" | "en"): string => {
  const list = packText(locale).missions;
  return list[(roll(seed, "mission", list.length) + page) % list.length] ?? "";
};
