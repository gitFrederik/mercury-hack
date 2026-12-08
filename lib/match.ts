import type { PairResult, Profile, Shared } from "./types";

const LATIN = /\p{Script=Latin}/u;

/** Lowercase, strip Latin accents (keep Cyrillic etc. intact), drop "feat." parts and punctuation. */
export function normalize(s: string): string {
  let t = s.normalize("NFKC").toLowerCase();
  t = t.replace(/\s*[([](feat|ft|with)\b.*$/u, "").replace(/\s+(feat\.?|ft\.)\s.*$/u, "");
  t = Array.from(t)
    .map((c) => (LATIN.test(c) ? c.normalize("NFD").replace(/[̀-ͯ]/g, "") : c))
    .join("");
  t = t.replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return t.replace(/^the /, "");
}

const w = (rank: number) => Math.max(0, (6 - rank) / 5); // rank 1..5 -> 1.0..0.2
const MAX = [1, 2, 3, 4, 5].reduce((s, r) => s + w(r) ** 2, 0); // 2.2

function rankedOverlap(a: string[], b: string[]): { score: number; shared: Shared[] } {
  const ib = new Map<string, number>();
  b.forEach((x, i) => {
    const k = normalize(x);
    if (k && !ib.has(k)) ib.set(k, i + 1);
  });
  const shared: Shared[] = [];
  let sum = 0;
  const seen = new Set<string>();
  a.forEach((x, i) => {
    const k = normalize(x);
    if (!k || seen.has(k)) return;
    seen.add(k);
    const rb = ib.get(k);
    if (rb) {
      sum += w(i + 1) * w(rb);
      shared.push({ name: x, rankA: i + 1, rankB: rb });
    }
  });
  return { score: Math.min(1, sum / MAX), shared };
}

export function genreScore(a: string | null, b: string | null): number {
  if (!a || !b) return 0;
  const na = normalize(a);
  const nb = normalize(b);
  if (na === nb) return 1;
  const ta = new Set(na.split(" "));
  const tb = nb.split(" ");
  const generic = new Set(["music", "pop", "the", "and"]);
  if (tb.some((t) => ta.has(t) && !generic.has(t))) return 0.5;
  if (tb.some((t) => ta.has(t))) return 0.25;
  return 0;
}

export function minutesScore(a: number | null, b: number | null): number {
  if (!a || !b || a <= 0 || b <= 0) return 0;
  return 1 - Math.min(1, Math.abs(Math.log(a / b)) / Math.log(4));
}

export const WEIGHTS = { artists: 0.45, songs: 0.25, genre: 0.2, minutes: 0.1 };

export function pair(a: Profile, b: Profile): PairResult {
  const ar = rankedOverlap(a.artists, b.artists);
  const so = rankedOverlap(a.songs, b.songs);
  const g = genreScore(a.genre, b.genre);
  const m = minutesScore(a.minutes, b.minutes);
  const score =
    WEIGHTS.artists * ar.score + WEIGHTS.songs * so.score + WEIGHTS.genre * g + WEIGHTS.minutes * m;
  return {
    score,
    artists: ar.score,
    songs: so.score,
    genre: g,
    minutes: m,
    sharedArtists: ar.shared,
    sharedSongs: so.shared,
  };
}

/** Best and worst match for `me` among `others` (excluding me). */
export function twinAndNemesis(me: Profile, others: Profile[]) {
  let twin: { profile: Profile; pair: PairResult } | null = null;
  let nemesis: { profile: Profile; pair: PairResult } | null = null;
  for (const o of others) {
    if (o.id === me.id) continue;
    const p = pair(me, o);
    if (!twin || p.score > twin.pair.score) twin = { profile: o, pair: p };
    const nd = nemesis ? Math.abs((nemesis.profile.minutes ?? 0) - (me.minutes ?? 0)) : 0;
    const od = Math.abs((o.minutes ?? 0) - (me.minutes ?? 0));
    if (!nemesis || p.score < nemesis.pair.score || (p.score === nemesis.pair.score && od > nd))
      nemesis = { profile: o, pair: p };
  }
  if (twin && nemesis && twin.profile.id === nemesis.profile.id) nemesis = null;
  return { twin, nemesis };
}
