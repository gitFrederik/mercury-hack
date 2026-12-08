import { after } from "next/server";
import { allProfiles, db, PUBLIC_COLS } from "@/lib/db";
import { buildContext, twinAndNemesis } from "@/lib/match";
import { pump } from "@/lib/pump";
import { personalStats } from "@/lib/stats";
import type { Profile } from "@/lib/types";

export async function GET(_req: Request, ctx: RouteContext<"/api/profile/[id]">) {
  const { id } = await ctx.params;
  after(() => pump());
  const profiles = await allProfiles();
  const me = profiles.find((p) => p.id === id);
  if (!me) return Response.json({ error: "Not found" }, { status: 404 });

  const queued = profiles.filter((p) => p.status === "queued");
  const queuePosition = me.status === "queued" ? queued.findIndex((p) => p.id === id) + 1 : 0;
  const done = profiles.filter((p) => p.status === "done");
  const room = buildContext(done);
  const isDone = me.status === "done";
  const { twin, nemesis, ranked } = isDone ? twinAndNemesis(me, done, room) : { twin: null, nemesis: null, ranked: [] };

  return Response.json({
    profile: me,
    queuePosition,
    parsingNow: profiles.filter((p) => p.status === "parsing").length,
    roomSize: done.length,
    twin,
    nemesis,
    // Top matches after the twin, so you see more people than just one
    matches: ranked.slice(1, 6),
    stats: isDone ? personalStats(me, done, room) : null,
  });
}

const clean = (v: unknown, n: number) =>
  Array.isArray(v)
    ? v.map((x) => String(x).trim().slice(0, 80)).filter(Boolean).slice(0, n)
    : [];

/** Manual correction of the parsed fields (or manual entry when parsing failed). */
export async function PATCH(req: Request, ctx: RouteContext<"/api/profile/[id]">) {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  if (!body?.token) return Response.json({ error: "Missing token" }, { status: 401 });

  const minutes = Number(String(body.minutes ?? "").replace(/[^\d]/g, "")) || null;
  const update: Partial<Profile> & { updated_at: string } = {
    artists: clean(body.artists, 5),
    songs: clean(body.songs, 5),
    minutes,
    genre: body.genre ? String(body.genre).trim().slice(0, 60) : null,
    status: "done",
    error: null,
    updated_at: new Date().toISOString(),
  };
  if (update.artists!.length === 0) return Response.json({ error: "Add at least one artist" }, { status: 400 });

  const { data, error } = await db()
    .from("profiles")
    .update(update)
    .eq("id", id)
    .eq("edit_token", body.token)
    .select(PUBLIC_COLS);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!data?.length) return Response.json({ error: "Not allowed" }, { status: 403 });
  return Response.json({ profile: data[0] });
}
