import { genreFamily, normalize, sameName, type RoomContext } from "./match";
import type { Profile } from "./types";

export type Crew = { artist: string; rank: number; others: string[] };

export type PersonalStats = {
  roomSize: number;
  /** For each of my artists, who else in the room has them */
  crews: Crew[];
  /** My artists nobody else here has */
  onlyMe: string[];
  /** People who share at least one artist or song with me */
  connections: number;
  /** % of the room I share at least one artist/song with */
  connectedPct: number;
  /** 0..100: how common my artists are in this room */
  mainstream: number;
  minutes: { rank: number; of: number; beatPct: number; days: number } | null;
  genre: { name: string; same: number; family: string | null; familyCount: number } | null;
  /** People whose top 5 songs include my #1 song */
  anthemTwins: string[];
  /** "Fans of X here also love Y" for my top artists, Y not in my list */
  alsoLove: { artist: string; suggestion: string; fans: number }[];
  badges: { emoji: string; label: string }[];
};

export function personalStats(me: Profile, done: Profile[], ctx: RoomContext): PersonalStats {
  const others = done.filter((p) => p.id !== me.id);
  const n = others.length;

  const crews: Crew[] = me.artists.map((artist, i) => ({
    artist,
    rank: i + 1,
    others: others.filter((o) => o.artists.some((x) => sameName(x, artist))).map((o) => o.nickname),
  }));
  const onlyMe = crews.filter((c) => c.others.length === 0).map((c) => c.artist);

  const connected = others.filter(
    (o) =>
      o.artists.some((x) => me.artists.some((y) => sameName(x, y))) ||
      o.songs.some((x) => me.songs.some((y) => sameName(x, y))),
  );

  const mainstream =
    n === 0 || crews.length === 0
      ? 0
      : Math.round((crews.reduce((s, c) => s + c.others.length / n, 0) / crews.length) * 100);

  let minutes: PersonalStats["minutes"] = null;
  if (me.minutes) {
    const all = done.filter((p) => p.minutes).map((p) => p.minutes!);
    const below = all.filter((m) => m < me.minutes!).length;
    const rank = all.filter((m) => m > me.minutes!).length + 1;
    minutes = {
      rank,
      of: all.length,
      beatPct: all.length > 1 ? Math.round((below / (all.length - 1)) * 100) : 0,
      days: me.minutes / 60 / 24,
    };
  }

  let genre: PersonalStats["genre"] = null;
  if (me.genre) {
    const g = normalize(me.genre);
    const family = genreFamily(me.genre);
    genre = {
      name: me.genre,
      same: others.filter((o) => o.genre && normalize(o.genre) === g).length,
      family,
      familyCount: family ? others.filter((o) => genreFamily(o.genre) === family).length : 0,
    };
  }

  const anthem = me.songs[0];
  const anthemTwins = anthem
    ? others.filter((o) => o.songs.some((s) => sameName(s, anthem))).map((o) => o.nickname)
    : [];

  // Fans of my artist X (excluding me) also love Y: pick the Y with the most co-fans.
  const mine = new Set(me.artists.map(normalize));
  const alsoLove: PersonalStats["alsoLove"] = [];
  for (const artist of me.artists.slice(0, 3)) {
    const fans = others.filter((o) => o.artists.some((x) => sameName(x, artist)));
    if (fans.length === 0) continue;
    const tally = new Map<string, { name: string; c: number }>();
    for (const f of fans)
      for (const y of f.artists) {
        const k = normalize(y);
        if (!k || mine.has(k) || sameName(y, artist)) continue;
        const e = tally.get(k) ?? { name: y, c: 0 };
        e.c++;
        tally.set(k, e);
      }
    const best = [...tally.values()].sort((a, b) => b.c - a.c)[0];
    if (best) alsoLove.push({ artist, suggestion: best.name, fans: best.c });
  }

  const badges: PersonalStats["badges"] = [];
  if (onlyMe.length >= 3) badges.push({ emoji: "🕵️", label: "Underground: 3+ artists nobody else has" });
  if (n >= 3 && mainstream >= 40) badges.push({ emoji: "📻", label: "Radio-friendly: your artists are everywhere here" });
  if (minutes && minutes.rank === 1 && minutes.of > 1) badges.push({ emoji: "👑", label: "Biggest listener in the room" });
  if (minutes && minutes.days >= 30) badges.push({ emoji: "🎧", label: `A full month of music (${minutes.days.toFixed(0)} days)` });
  if (anthemTwins.length > 0) badges.push({ emoji: "🎤", label: `Your #1 song is shared with ${anthemTwins.length}` });
  if (n >= 3 && connected.length === n) badges.push({ emoji: "🕸️", label: "Connected to everyone in the room" });
  const topArtistInRoom = [...ctx.count.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topArtistInRoom && me.artists[0] && normalize(me.artists[0]) === topArtistInRoom[0] && topArtistInRoom[1] > 1)
    badges.push({ emoji: "⭐", label: `Your #1 is the room's #1: ${me.artists[0]}` });

  return {
    roomSize: done.length,
    crews,
    onlyMe,
    connections: connected.length,
    connectedPct: n ? Math.round((connected.length / n) * 100) : 0,
    mainstream,
    minutes,
    genre,
    anthemTwins,
    alsoLove,
    badges,
  };
}
