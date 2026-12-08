import { buildContext, genreFamily, normalize, pair } from "./match";
import type { Profile } from "./types";

export type Edge = { source: string; target: string; score: number; shared: string[]; similar: boolean };

export type Superlative = { title: string; emoji: string; who: string; detail: string };

export type RoomStats = {
  people: number;
  totalMinutes: number;
  years: number;
  distinctArtists: number;
  /** % of people sharing at least one artist or song with someone else */
  connectedPct: number;
  topArtists: { name: string; count: number; weight: number }[];
  topSongs: { name: string; count: number }[];
  genres: { name: string; count: number }[];
  families: { name: string; count: number }[];
  /** Artist pairs loved by the same people */
  duos: { a: string; b: string; count: number }[];
  leaderboard: { who: string; minutes: number }[];
  superlatives: Superlative[];
  funFacts: string[];
};

const w = (rank: number) => 1 - (rank - 1) * 0.12;

function tally(lists: string[][], weighted: boolean) {
  const m = new Map<string, { name: string; count: number; weight: number }>();
  for (const list of lists) {
    const seen = new Set<string>();
    list.forEach((x, i) => {
      const k = normalize(x);
      if (!k || seen.has(k)) return;
      seen.add(k);
      const e = m.get(k) ?? { name: x, count: 0, weight: 0 };
      e.count += 1;
      e.weight += weighted ? w(i + 1) : 1;
      m.set(k, e);
    });
  }
  return [...m.values()].sort((a, b) => b.weight - a.weight || b.count - a.count);
}

export function computeRoom(profiles: Profile[]) {
  const done = profiles.filter((p) => p.status === "done");
  const n = done.length;
  const ctx = buildContext(done);

  // Pairwise scores
  const edges: Edge[] = [];
  const meanSim = new Map<string, number>();
  const connected = new Set<string>();
  let bestPair: { a: Profile; b: Profile; score: number } | null = null;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = done[i];
      const b = done[j];
      const p = pair(a, b, ctx);
      meanSim.set(a.id, (meanSim.get(a.id) ?? 0) + p.score);
      meanSim.set(b.id, (meanSim.get(b.id) ?? 0) + p.score);
      if (!bestPair || p.score > bestPair.score) bestPair = { a, b, score: p.score };
      const shared = [...p.sharedArtists, ...p.sharedSongs].map((s) => s.name);
      if (shared.length > 0) {
        connected.add(a.id);
        connected.add(b.id);
      }
      if (shared.length > 0 || p.similarArtists.length > 0 || p.score >= 0.45)
        edges.push({ source: a.id, target: b.id, score: p.score, shared, similar: shared.length === 0 });
    }
  }

  const totalMinutes = done.reduce((s, p) => s + (p.minutes ?? 0), 0);
  const artistTally = tally(
    done.map((p) => p.artists),
    true,
  );
  const topArtists = artistTally.slice(0, 10);
  const topSongs = tally(
    done.map((p) => p.songs),
    false,
  )
    .slice(0, 10)
    .map(({ name, count }) => ({ name, count }));
  const genres = tally(
    done.map((p) => (p.genre ? [p.genre] : [])),
    false,
  ).map(({ name, count }) => ({ name, count }));
  const famMap = new Map<string, number>();
  for (const p of done) {
    const f = genreFamily(p.genre) ?? (p.genre ? "Other" : null);
    if (f) famMap.set(f, (famMap.get(f) ?? 0) + 1);
  }
  const families = [...famMap.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);

  const display = new Map(artistTally.map((a) => [normalize(a.name), a.name]));
  const duos = [...ctx.co.entries()]
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k, count]) => {
      const [x, y] = k.split("\u0000");
      return { a: display.get(x) ?? x, b: display.get(y) ?? y, count };
    });

  const leaderboard = done
    .filter((p) => p.minutes)
    .sort((a, b) => b.minutes! - a.minutes!)
    .slice(0, 5)
    .map((p) => ({ who: p.nickname, minutes: p.minutes! }));

  const superlatives: Superlative[] = [];
  if (n >= 2) {
    const byMinutes = done.filter((p) => p.minutes).sort((a, b) => b.minutes! - a.minutes!);
    if (byMinutes.length) {
      const top = byMinutes[0];
      superlatives.push({
        title: "Touch Grass Award",
        emoji: "🌱",
        who: top.nickname,
        detail: `${top.minutes!.toLocaleString("en-US")} minutes, that's ${(top.minutes! / 60 / 24).toFixed(1)} full days`,
      });
      const low = byMinutes[byMinutes.length - 1];
      if (low.id !== top.id)
        superlatives.push({
          title: "Has a Life",
          emoji: "🧘",
          who: low.nickname,
          detail: `only ${low.minutes!.toLocaleString("en-US")} minutes`,
        });
    }
    if (bestPair)
      superlatives.push({
        title: "Couple of the Night",
        emoji: "💞",
        who: `${bestPair.a.nickname} × ${bestPair.b.nickname}`,
        detail: `${Math.round(bestPair.score * 100)}% taste match`,
      });
  }
  if (n >= 3) {
    const ranked = [...done].sort((a, b) => (meanSim.get(b.id) ?? 0) - (meanSim.get(a.id) ?? 0));
    const basic = ranked[0];
    superlatives.push({
      title: "Most Basic",
      emoji: "🧢",
      who: basic.nickname,
      detail: `avg ${Math.round(((meanSim.get(basic.id) ?? 0) / (n - 1)) * 100)}% match with everyone`,
    });
    const niche = done
      .map((p) => ({ p, uniq: [...new Set(p.artists.map(normalize))].filter((k) => k && ctx.count.get(k) === 1) }))
      .sort((a, b) => b.uniq.length - a.uniq.length)[0];
    if (niche && niche.uniq.length > 0)
      superlatives.push({
        title: "Most Niche",
        emoji: "🕳️",
        who: niche.p.nickname,
        detail: `${niche.uniq.length}/5 artists nobody else here listens to`,
      });
    const loner = ranked[ranked.length - 1];
    if (loner.id !== basic.id)
      superlatives.push({
        title: "Lone Wolf",
        emoji: "🐺",
        who: loner.nickname,
        detail: `avg ${Math.round(((meanSim.get(loner.id) ?? 0) / (n - 1)) * 100)}% match. Nobody gets you`,
      });
  }

  const connectedPct = n ? Math.round((connected.size / n) * 100) : 0;
  const funFacts: string[] = [];
  if (topArtists[0] && topArtists[0].count >= 2)
    funFacts.push(`${topArtists[0].count} of ${n} people have ${topArtists[0].name} in their top 5`);
  const drake = topArtists.find((a) => normalize(a.name) === "drake");
  if (drake && drake !== topArtists[0]) funFacts.push(`The Drake count: ${drake.count}`);
  if (families[0] && n >= 2)
    funFacts.push(`${Math.round((families[0].count / n) * 100)}% of the room is ${families[0].name}`);
  if (topSongs[0] && topSongs[0].count >= 2)
    funFacts.push(`"${topSongs[0].name}" is the room's anthem (${topSongs[0].count} people)`);
  if (n >= 2) funFacts.push(`${connectedPct}% of people share an artist or song with someone here`);
  if (duos[0]) funFacts.push(`${duos[0].a} fans also love ${duos[0].b} (${duos[0].count} people)`);

  const stats: RoomStats = {
    people: n,
    totalMinutes,
    years: totalMinutes / 60 / 24 / 365,
    distinctArtists: ctx.count.size,
    connectedPct,
    topArtists,
    topSongs,
    genres,
    families,
    duos,
    leaderboard,
    superlatives,
    funFacts,
  };
  return { stats, edges: strongest(edges, n > 40 ? 2 : n > 15 ? 3 : 6) };
}

/** Keep only each person's K strongest links so big rooms don't turn into a hairball. */
function strongest(edges: Edge[], k: number): Edge[] {
  const byNode = new Map<string, Edge[]>();
  for (const e of edges)
    for (const id of [e.source, e.target]) {
      if (!byNode.has(id)) byNode.set(id, []);
      byNode.get(id)!.push(e);
    }
  const kept = new Set<Edge>();
  for (const list of byNode.values()) list.sort((a, b) => b.score - a.score).slice(0, k).forEach((e) => kept.add(e));
  return [...kept];
}
