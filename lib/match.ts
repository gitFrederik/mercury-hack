import type { PairResult, Profile, Shared, Similar } from "./types";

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

const tokens = (k: string) => k.split(" ").filter((t) => t.length >= 2 && t !== "and");

/**
 * Same artist/song, tolerant of duos and suffixes:
 * "Miyagi" matches "Miyagi & Andy Panda", "Ski Aggu" matches "Ski Aggu & Joost".
 */
export function sameName(a: string, b: string): boolean {
  const x = normalize(a);
  const y = normalize(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const tx = tokens(x);
  const ty = tokens(y);
  const [small, big] = tx.length <= ty.length ? [tx, new Set(ty)] : [ty, new Set(tx)];
  return small.length > 0 && small.join("").length >= 4 && small.every((t) => big.has(t));
}

// ---------- Room context: "similar artists" learned from who listens to what in this room ----------

export type RoomContext = {
  /** normalized artist -> number of profiles with it */
  count: Map<string, number>;
  /** "a\u0000b" (sorted) -> number of profiles with both artists */
  co: Map<string, number>;
};

const pairKey = (a: string, b: string) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`);
const artistKeys = (p: Profile) => [...new Set(p.artists.map(normalize).filter(Boolean))];

export function buildContext(profiles: Profile[]): RoomContext {
  const count = new Map<string, number>();
  const co = new Map<string, number>();
  for (const p of profiles) {
    const ks = artistKeys(p);
    for (const k of ks) count.set(k, (count.get(k) ?? 0) + 1);
    for (let i = 0; i < ks.length; i++)
      for (let j = i + 1; j < ks.length; j++) {
        const key = pairKey(ks[i], ks[j]);
        co.set(key, (co.get(key) ?? 0) + 1);
      }
  }
  return { count, co };
}

/**
 * How often artists x and y are loved by the same people, ignoring the two people being compared
 * (so A and B can't vouch for their own match). Cosine over co-occurrence, 0..1.
 */
export function artistAffinity(ctx: RoomContext, x: string, y: string, a: Profile, b: Profile): number {
  if (x === y) return 1;
  const ka = new Set(artistKeys(a));
  const kb = new Set(artistKeys(b));
  const both = (s: Set<string>) => (s.has(x) && s.has(y) ? 1 : 0);
  const has = (s: Set<string>, k: string) => (s.has(k) ? 1 : 0);
  const co = (ctx.co.get(pairKey(x, y)) ?? 0) - both(ka) - both(kb);
  if (co <= 0) return 0;
  const cx = (ctx.count.get(x) ?? 0) - has(ka, x) - has(kb, x);
  const cy = (ctx.count.get(y) ?? 0) - has(ka, y) - has(kb, y);
  if (cx <= 0 || cy <= 0) return 0;
  return Math.min(1, co / Math.sqrt(cx * cy));
}

// ---------- Genre families (no external data: keyword rules) ----------

const FAMILIES: [string, RegExp][] = [
  ["Hip Hop", /hip ?hop|\brap\b|trap|drill|grime|boom bap|deutschrap/],
  ["R&B / Soul", /\br ?(and|n)? ?b\b|rnb|soul|funk/],
  ["Latin", /latin|reggaeton|urbano|bachata|salsa|cumbia|corrido|dembow/],
  ["Electronic", /techno|house|edm|electro|dance|trance|dubstep|drum and bass|dnb|hardstyle|garage|ambient|lo ?fi|synthwave/],
  ["Rock / Indie", /rock|indie|alternative|\balt\b|punk|metal|grunge|emo|shoegaze/],
  ["Folk / Country", /folk|country|singer songwriter|acoustic|americana/],
  ["Classical / Jazz", /classical|soundtrack|score|orchestra|piano|jazz|instrumental|neoclassical/],
  ["Pop", /pop|schlager/],
];

export function genreFamily(genre: string | null | undefined): string | null {
  if (!genre) return null;
  const g = normalize(genre);
  for (const [name, re] of FAMILIES) if (re.test(g)) return name;
  return null;
}

const GENERIC = new Set(["music", "pop", "and", "hip", "hop", "rap", "rock", "indie", "alternative", "dance"]);

export function genreScore(a: string | null, b: string | null): number {
  if (!a || !b) return 0;
  const na = normalize(a);
  const nb = normalize(b);
  if (na === nb) return 1;
  const ta = new Set(tokens(na));
  const sharedSpecific = tokens(nb).some((t) => ta.has(t) && !GENERIC.has(t)); // e.g. "german"
  const fa = genreFamily(a);
  const sameFamily = fa !== null && fa === genreFamily(b);
  if (sameFamily) return sharedSpecific ? 0.85 : 0.7;
  if (sharedSpecific) return 0.35;
  return 0;
}

export function minutesScore(a: number | null, b: number | null): number {
  if (!a || !b || a <= 0 || b <= 0) return 0;
  return 1 - Math.min(1, Math.abs(Math.log(a / b)) / Math.log(4));
}

// ---------- Pair scoring ----------

/** Gentle rank weights: a #1 vs #4 match still counts a lot. */
const w = (rank: number) => 1 - (rank - 1) * 0.12; // 1, .88, .76, .64, .52
const MAX = [1, 2, 3, 4, 5].reduce((s, r) => s + w(r) ** 2, 0);
/**
 * Diminishing returns, generous on purpose: the first shared artist matters most,
 * and ~3 of 5 shared (at similar ranks) already counts as a full match.
 */
const curve = (x: number) => Math.min(1, 1.3 * Math.sqrt(Math.max(0, x)));
const SIMILAR_CREDIT = 0.6;

type Cand = { i: number; j: number; credit: number; value: number };

function greedy(cands: Cand[]) {
  cands.sort((x, y) => y.value - x.value);
  const ui = new Set<number>();
  const uj = new Set<number>();
  const picked: Cand[] = [];
  for (const c of cands) {
    if (c.value <= 0 || ui.has(c.i) || uj.has(c.j)) continue;
    ui.add(c.i);
    uj.add(c.j);
    picked.push(c);
  }
  return picked;
}

function overlap(a: string[], b: string[]) {
  const cands: Cand[] = [];
  a.forEach((x, i) =>
    b.forEach((y, j) => {
      if (sameName(x, y)) cands.push({ i, j, credit: 1, value: w(i + 1) * w(j + 1) });
    }),
  );
  const picked = greedy(cands);
  const sum = picked.reduce((s, c) => s + c.value, 0);
  const shared: Shared[] = picked
    .sort((x, y) => x.i - y.i)
    .map((c) => ({ name: a[c.i], rankA: c.i + 1, rankB: c.j + 1 }));
  return { sum, shared, usedA: new Set(picked.map((c) => c.i)), usedB: new Set(picked.map((c) => c.j)) };
}

export const WEIGHTS = { artists: 0.4, songs: 0.2, genre: 0.25, minutes: 0.15 };

export function pair(a: Profile, b: Profile, ctx?: RoomContext): PairResult {
  const ar = overlap(a.artists, b.artists);
  let artistSum = ar.sum;
  const similarArtists: Similar[] = [];
  if (ctx) {
    const cands: Cand[] = [];
    a.artists.forEach((x, i) => {
      if (ar.usedA.has(i)) return;
      b.artists.forEach((y, j) => {
        if (ar.usedB.has(j)) return;
        const aff = artistAffinity(ctx, normalize(x), normalize(y), a, b);
        if (aff > 0) cands.push({ i, j, credit: aff, value: SIMILAR_CREDIT * aff * w(i + 1) * w(j + 1) });
      });
    });
    for (const c of greedy(cands)) {
      artistSum += c.value;
      similarArtists.push({ mine: a.artists[c.i], theirs: b.artists[c.j], affinity: c.credit });
    }
  }
  const so = overlap(a.songs, b.songs);
  const artists = curve(artistSum / MAX);
  const songs = curve(so.sum / MAX);
  const g = genreScore(a.genre, b.genre);
  const m = minutesScore(a.minutes, b.minutes);
  const score =
    WEIGHTS.artists * artists + WEIGHTS.songs * songs + WEIGHTS.genre * g + WEIGHTS.minutes * m;
  return {
    score,
    artists,
    songs,
    genre: g,
    minutes: m,
    sharedArtists: ar.shared,
    sharedSongs: so.shared,
    similarArtists,
  };
}

/** All other done profiles ranked by match, best first. */
export function rankMatches(me: Profile, others: Profile[], ctx?: RoomContext) {
  return others
    .filter((o) => o.id !== me.id)
    .map((o) => ({ profile: o, pair: pair(me, o, ctx) }))
    .sort((x, y) => y.pair.score - x.pair.score);
}

/** Best and worst match for `me` among `others` (excluding me). */
export function twinAndNemesis(me: Profile, others: Profile[], ctx?: RoomContext) {
  const ranked = rankMatches(me, others, ctx);
  const twin = ranked[0] ?? null;
  const nemesis = ranked.length > 1 ? ranked[ranked.length - 1] : null;
  return { twin, nemesis, ranked };
}
