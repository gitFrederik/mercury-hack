import { describe, expect, it } from "vitest";
import {
  artistAffinity, buildContext, genreFamily, genreScore, minutesScore, normalize, pair, sameName, twinAndNemesis,
} from "../lib/match";
import { computeRoom } from "../lib/room";
import { personalStats } from "../lib/stats";
import type { Profile } from "../lib/types";

const mk = (id: string, artists: string[], songs: string[], minutes: number, genre: string): Profile => ({
  id, nickname: id, status: "done", artists, songs, minutes, genre, error: null, is_seed: false, created_at: "",
});

const me = mk("me", ["The Limba", "Pashanim", "Olexesh", "Luciano", "Drake"],
  ["Стерва", "Винчестер", "Zbog Tebe", "Ballon d'Or", "Обманула"], 42973, "German Hip Hop");

describe("names", () => {
  it("normalize strips accents, the, feat and punctuation but keeps Cyrillic", () => {
    expect(normalize("Beyoncé")).toBe("beyonce");
    expect(normalize("The Limba")).toBe("limba");
    expect(normalize("Ballon d'Or (feat. X)")).toBe("ballon d or");
    expect(normalize("Йога")).toBe("йога");
  });
  it("sameName tolerates duos but not unrelated names", () => {
    expect(sameName("Miyagi", "Miyagi & Andy Panda")).toBe(true);
    expect(sameName("Ski Aggu", "Ski Aggu & Joost")).toBe(true);
    expect(sameName("Lil Baby", "Lil Wayne")).toBe(false);
    expect(sameName("Jo", "Jo Jo Gunne")).toBe(false); // too short to fuzzy-match
  });
});

describe("pair", () => {
  it("identical profile scores 100%", () => {
    expect(pair(me, { ...me, id: "x" }).score).toBeCloseTo(1, 5);
  });
  it("disjoint profile only gets minutes credit", () => {
    const other = mk("o", ["A1", "B1", "C1", "D1", "E1"], ["a1", "b1", "c1", "d1", "e1"], 42973, "Classical");
    const p = pair(me, other);
    expect(p.artists).toBe(0);
    expect(p.songs).toBe(0);
    expect(p.score).toBeCloseTo(0.15, 5);
  });
  it("is not too strict: one shared artist + same genre family is a decent match", () => {
    const other = mk("o", ["Ski Aggu", "Apache 207", "Luciano"], [], 30000, "Deutschrap");
    const p = pair(me, other);
    expect(p.sharedArtists.map((s) => s.name)).toEqual(["Luciano"]);
    expect(p.genre).toBe(0.7);
    expect(p.score).toBeGreaterThan(0.45);
  });
  it("reports shared items with ranks, case and accent insensitive", () => {
    const other = mk("o", ["pashanim", "Limba"], ["стерва"], 40000, "german hip-hop");
    const p = pair(me, other);
    expect(p.sharedArtists.map((s) => [s.rankA, s.rankB])).toEqual([[1, 2], [2, 1]]);
    expect(p.sharedSongs).toHaveLength(1);
    expect(p.genre).toBe(1);
  });
});

describe("similar artists from the room", () => {
  const a = mk("a", ["Pashanim"], [], 1000, "Pop");
  const b = mk("b", ["Ski Aggu"], [], 1000, "Pop");
  const fan1 = mk("f1", ["Pashanim", "Ski Aggu"], [], 1000, "Pop");
  const fan2 = mk("f2", ["Pashanim", "Ski Aggu", "Drake"], [], 1000, "Pop");
  it("credits artists that the same third people love", () => {
    const ctx = buildContext([a, b, fan1, fan2]);
    expect(artistAffinity(ctx, "pashanim", "ski aggu", a, b)).toBeCloseTo(1, 5);
    const p = pair(a, b, ctx);
    expect(p.similarArtists).toEqual([{ mine: "Pashanim", theirs: "Ski Aggu", affinity: 1 }]);
    expect(p.artists).toBeGreaterThan(0);
    expect(pair(a, b).artists).toBe(0); // no room context, no credit
  });
  it("A and B cannot vouch for themselves", () => {
    const x = mk("x", ["Pashanim", "Ski Aggu"], [], 1000, "Pop");
    const y = mk("y", ["Ski Aggu", "Pashanim"], [], 1000, "Pop");
    const ctx = buildContext([x, y]);
    expect(artistAffinity(ctx, "pashanim", "ski aggu", x, y)).toBe(0);
  });
});

describe("genres + minutes", () => {
  it("families", () => {
    expect(genreFamily("German Hip Hop")).toBe("Hip Hop");
    expect(genreFamily("Deutschrap")).toBe("Hip Hop");
    expect(genreFamily("K-Pop")).toBe("Pop");
    expect(genreFamily("Techno")).toBe("Electronic");
    expect(genreScore("German Hip Hop", "Hip Hop")).toBe(0.7);
    expect(genreScore("German Hip Hop", "German Pop")).toBe(0.35);
    expect(genreScore("Pop", "Techno")).toBe(0);
  });
  it("minutes", () => {
    expect(minutesScore(1000, 1000)).toBe(1);
    expect(minutesScore(1000, 4000)).toBe(0);
    expect(minutesScore(null, 4000)).toBe(0);
  });
});

describe("twinAndNemesis + room + personal stats", () => {
  const a = mk("a", ["Pashanim", "Luciano"], ["Ballon d'Or"], 40000, "German Hip Hop");
  const b = mk("b", ["Taylor Swift"], ["Espresso"], 9000, "Pop");
  const c = mk("c", ["Pashanim", "Ski Aggu"], [], 20000, "Rap");
  it("picks best and worst and ranks everyone", () => {
    const r = twinAndNemesis(me, [me, a, b, c], buildContext([me, a, b, c]));
    expect(r.twin?.profile.id).toBe("a");
    expect(r.nemesis?.profile.id).toBe("b");
    expect(r.ranked).toHaveLength(3);
  });
  it("room stats", () => {
    const { stats, edges } = computeRoom([me, a, b, c]);
    expect(stats.people).toBe(4);
    expect(stats.topArtists[0].name).toBe("Pashanim");
    expect(stats.duos[0]).toMatchObject({ count: 2 });
    expect(stats.families[0]).toEqual({ name: "Hip Hop", count: 3 });
    expect(stats.leaderboard[0].who).toBe("me");
    expect(edges.some((e) => e.source === "me" && e.target === "a")).toBe(true);
  });
  it("personal stats", () => {
    const all = [me, a, b, c];
    const s = personalStats(me, all, buildContext(all));
    expect(s.crews[1]).toEqual({ artist: "Pashanim", rank: 2, others: ["a", "c"] });
    expect(s.onlyMe).toEqual(["The Limba", "Olexesh", "Drake"]);
    expect(s.connections).toBe(2);
    expect(s.minutes).toMatchObject({ rank: 1, of: 4, beatPct: 100 });
    expect(s.genre).toMatchObject({ same: 1, family: "Hip Hop", familyCount: 2 });
    expect(s.alsoLove[0]).toMatchObject({ artist: "Pashanim" });
  });
});
