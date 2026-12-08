import { describe, expect, it } from "vitest";
import { genreScore, minutesScore, normalize, pair, twinAndNemesis } from "../lib/match";
import { computeRoom } from "../lib/room";
import type { Profile } from "../lib/types";

const mk = (id: string, artists: string[], songs: string[], minutes: number, genre: string): Profile => ({
  id, nickname: id, status: "done", artists, songs, minutes, genre, error: null, is_seed: false, created_at: "",
});

const me = mk("me", ["The Limba", "Pashanim", "Olexesh", "Luciano", "Drake"],
  ["Стерва", "Винчестер", "Zbog Tebe", "Ballon d'Or", "Обманула"], 42973, "German Hip Hop");

describe("normalize", () => {
  it("strips accents, the, feat and punctuation but keeps Cyrillic", () => {
    expect(normalize("Beyoncé")).toBe("beyonce");
    expect(normalize("The Limba")).toBe("limba");
    expect(normalize("Ballon d'Or (feat. X)")).toBe("ballon d or");
    expect(normalize("Йога")).toBe("йога");
    expect(normalize(" Стерва ")).toBe("стерва");
  });
});

describe("pair", () => {
  it("identical profile scores 100%", () => {
    expect(pair(me, { ...me, id: "x" }).score).toBeCloseTo(1, 5);
  });
  it("disjoint profile only gets genre/minutes credit", () => {
    const other = mk("o", ["A", "B", "C", "D", "E"], ["a", "b", "c", "d", "e"], 42973, "Pop");
    const p = pair(me, other);
    expect(p.artists).toBe(0);
    expect(p.songs).toBe(0);
    expect(p.score).toBeCloseTo(0.1, 5);
  });
  it("reports shared items with ranks, case and accent insensitive", () => {
    const other = mk("o", ["pashanim", "Limba"], ["стерва"], 40000, "german hip-hop");
    const p = pair(me, other);
    expect(p.sharedArtists.map((s) => [s.rankA, s.rankB])).toEqual([[1, 2], [2, 1]]);
    expect(p.sharedSongs).toHaveLength(1);
    expect(p.genre).toBe(1);
  });
});

describe("helpers", () => {
  it("genre partial overlap", () => {
    expect(genreScore("German Hip Hop", "Hip Hop")).toBe(0.5);
    expect(genreScore("Pop", "Techno")).toBe(0);
  });
  it("minutes", () => {
    expect(minutesScore(1000, 1000)).toBe(1);
    expect(minutesScore(1000, 4000)).toBe(0);
    expect(minutesScore(null, 4000)).toBe(0);
  });
});

describe("twinAndNemesis + room", () => {
  const a = mk("a", ["Pashanim", "Luciano"], ["Ballon d'Or"], 40000, "German Hip Hop");
  const b = mk("b", ["Taylor Swift"], ["Espresso"], 9000, "Pop");
  it("picks best and worst", () => {
    const r = twinAndNemesis(me, [me, a, b]);
    expect(r.twin?.profile.id).toBe("a");
    expect(r.nemesis?.profile.id).toBe("b");
  });
  it("room stats", () => {
    const { stats, edges } = computeRoom([me, a, b]);
    expect(stats.people).toBe(3);
    expect(stats.topArtists[0].count).toBe(2);
    expect(edges.some((e) => e.source === "me" && e.target === "a")).toBe(true);
    expect(stats.superlatives.length).toBeGreaterThan(0);
  });
});
