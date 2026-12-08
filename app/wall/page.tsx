"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { genreColor } from "@/lib/colors";
import { buildContext, twinAndNemesis } from "@/lib/match";
import type { Edge, RoomStats } from "@/lib/room";
import type { Profile } from "@/lib/types";

const Graph = dynamic(() => import("@/components/Graph"), { ssr: false });

type Room = { profiles: Profile[]; queue: { queued: number; parsing: number }; stats: RoomStats; edges: Edge[] };
type Toast = { key: string; text: string };

const noop = () => () => {};
const PANELS = ["wrapped", "artists", "duos", "superlatives", "leaderboard", "genres"] as const;

export default function Wall() {
  const [room, setRoom] = useState<Room | null>(null);
  const url = useSyncExternalStore(
    noop,
    () => process.env.NEXT_PUBLIC_PUBLIC_URL || window.location.origin,
    () => "",
  );
  const [panel, setPanel] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const res = await fetch("/api/room", { cache: "no-store" });
        if (!res.ok) return;
        const r: Room = await res.json();
        if (!alive) return;
        const done = r.profiles.filter((p) => p.status === "done");
        if (seen.current) {
          const fresh = done.filter((p) => !seen.current!.has(p.id));
          if (fresh.length) {
            const ctx = buildContext(done);
            const items = fresh.map((p) => {
              const { twin } = twinAndNemesis(p, done, ctx);
              return {
                key: p.id,
                text: twin
                  ? `🎉 ${p.nickname} joined. Twin: ${twin.profile.nickname} (${Math.round(twin.pair.score * 100)}%)`
                  : `🎉 ${p.nickname} joined`,
              };
            });
            setToasts((t) => [...items, ...t].slice(0, 4));
          }
        }
        seen.current = new Set(done.map((p) => p.id));
        setRoom(r);
      } catch {}
    }
    const first = setTimeout(load, 0);
    const t = setInterval(load, 2000);
    const rot = setInterval(() => setPanel((p) => (p + 1) % PANELS.length), 9000);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(t);
      clearInterval(rot);
    };
  }, []);

  const done = room?.profiles.filter((p) => p.status === "done") ?? [];
  const pending = room?.profiles.filter((p) => p.status === "queued" || p.status === "parsing") ?? [];
  const s = room?.stats;

  return (
    <main className="bg-aurora min-h-dvh w-full grid grid-cols-1 lg:h-dvh lg:overflow-hidden lg:grid-cols-[1fr_440px]">
      <section className="relative h-[62dvh] lg:h-auto">
        <div className="absolute top-4 left-4 lg:top-6 lg:left-8 z-10 pointer-events-none">
          <h1 className="text-4xl lg:text-6xl font-black leading-none">
            Wrapped <span className="text-hot">Twins</span>
          </h1>
          <p className="text-zinc-300 mt-2 text-sm lg:text-xl">
            {done.length} people<span className="hidden lg:inline"> · solid line = shared artist/song · dashed = similar taste</span>
          </p>
        </div>
        {done.length > 0 ? (
          <Graph profiles={done} edges={room!.edges} />
        ) : (
          <div className="absolute inset-0 grid place-items-center text-xl lg:text-3xl text-zinc-400 px-6 text-center">
            Be the first to upload your Wrapped
          </div>
        )}
        <div className="absolute bottom-3 left-3 right-3 lg:bottom-6 lg:left-8 lg:right-auto z-10 flex flex-col gap-2 pointer-events-none">
          {toasts.map((t) => (
            <div key={t.key} className="card px-4 py-2 lg:px-5 lg:py-3 text-sm lg:text-xl font-semibold pop-in">
              {t.text}
            </div>
          ))}
        </div>
      </section>

      <aside className="border-t lg:border-t-0 lg:border-l border-white/10 bg-black/30 p-4 lg:p-7 flex flex-col gap-4 lg:gap-6 lg:overflow-hidden pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Link href="/" className="lg:hidden rounded-full bg-pop text-black font-bold text-center py-3">Upload your Wrapped →</Link>
        <div className="hidden lg:flex items-center gap-5">
          <div className="bg-white p-3 rounded-2xl shrink-0">
            {url && <QRCodeSVG value={url} size={150} />}
          </div>
          <div>
            <p className="text-2xl font-black leading-tight">Scan & upload your Wrapped</p>
            <p className="text-zinc-400 mt-1 break-all">{url.replace(/^https?:\/\//, "")}</p>
          </div>
        </div>

        {pending.length > 0 && (
          <div className="card p-4">
            <p className="text-sm text-zinc-400 mb-2">
              Mercura is reading {room!.queue.parsing} · {room!.queue.queued} in line
            </p>
            <div className="flex flex-wrap gap-2">
              {pending.slice(0, 12).map((p) => (
                <span key={p.id} className={`px-3 py-1 rounded-full text-sm ${p.status === "parsing" ? "bg-pop/20 text-pop animate-pulse" : "bg-white/10"}`}>
                  {p.nickname}
                </span>
              ))}
            </div>
          </div>
        )}

        {s && s.people > 0 && (
          <div key={panel} className="card p-5 lg:p-6 lg:flex-1 min-h-80 pop-in overflow-hidden">
            {PANELS[panel] === "wrapped" && (
              <div className="flex flex-col gap-5">
                <p className="font-mono text-pop tracking-widest uppercase text-sm">Room Wrapped</p>
                <div>
                  <p className="text-zinc-400">Together this room listened</p>
                  <p className="text-5xl lg:text-6xl font-black text-sun">{s.years.toFixed(1)} years</p>
                  <p className="text-zinc-400">{s.totalMinutes.toLocaleString("en-US")} minutes of music</p>
                </div>
                <p className="text-zinc-400 -mt-2">{s.distinctArtists} different artists in the room</p>
                <ul className="space-y-2 lg:text-lg">
                  {s.funFacts.map((f) => (
                    <li key={f}>✦ {f}</li>
                  ))}
                </ul>
              </div>
            )}
            {PANELS[panel] === "artists" && (
              <div className="flex flex-col gap-3">
                <p className="font-mono text-pop tracking-widest uppercase text-sm">Room Top Artists</p>
                {s.topArtists.slice(0, 8).map((a, i) => (
                  <div key={a.name} className="flex items-center gap-3">
                    <span className="w-6 text-zinc-500 font-bold">{i + 1}</span>
                    <div className="flex-1">
                      <div className="flex justify-between text-lg font-bold">
                        <span className="truncate">{a.name}</span>
                        <span className="text-zinc-400 text-sm">{a.count}×</span>
                      </div>
                      <div className="h-2 rounded bg-white/10">
                        <div className="h-full rounded bg-pop" style={{ width: `${(a.weight / s.topArtists[0].weight) * 100}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {PANELS[panel] === "duos" && (
              <div className="flex flex-col gap-3">
                <p className="font-mono text-pop tracking-widest uppercase text-sm">Artists that go together</p>
                {s.duos.length === 0 && <p className="text-zinc-400">Need a few more people…</p>}
                {s.duos.map((d) => (
                  <div key={d.a + d.b} className="flex items-center gap-3">
                    <p className="flex-1 text-lg font-bold min-w-0 truncate">
                      {d.a} <span className="text-hot">+</span> {d.b}
                    </p>
                    <span className="text-zinc-400 shrink-0">{d.count} fans</span>
                  </div>
                ))}
                <p className="text-zinc-500 text-sm mt-2">Same people love both. That&apos;s how dashed lines are made.</p>
              </div>
            )}
            {PANELS[panel] === "leaderboard" && (
              <div className="flex flex-col gap-3">
                <p className="font-mono text-pop tracking-widest uppercase text-sm">Minutes leaderboard</p>
                {s.leaderboard.map((l, i) => (
                  <div key={l.who + i} className="flex items-center gap-3">
                    <span className="w-8 text-2xl">{["🥇", "🥈", "🥉", "4", "5"][i]}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between gap-2 text-lg font-bold">
                        <span className="truncate">{l.who}</span>
                        <span className="text-sun tabular-nums">{l.minutes.toLocaleString("en-US")}</span>
                      </div>
                      <div className="h-2 rounded bg-white/10">
                        <div className="h-full rounded bg-sun" style={{ width: `${(l.minutes / s.leaderboard[0].minutes) * 100}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {PANELS[panel] === "superlatives" && (
              <div className="flex flex-col gap-4">
                <p className="font-mono text-pop tracking-widest uppercase text-sm">Superlatives</p>
                {s.superlatives.length === 0 && <p className="text-zinc-400">Need a few more people…</p>}
                {s.superlatives.map((x) => (
                  <div key={x.title} className="flex gap-3 items-start">
                    <span className="text-3xl">{x.emoji}</span>
                    <div>
                      <p className="text-zinc-400 text-sm">{x.title}</p>
                      <p className="text-xl font-black">{x.who}</p>
                      <p className="text-zinc-400 text-sm">{x.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {PANELS[panel] === "genres" && (
              <div className="flex flex-col gap-3">
                <p className="font-mono text-pop tracking-widest uppercase text-sm">Genres in the room</p>
                <div className="flex h-4 rounded-full overflow-hidden mb-2">
                  {s.families.map((f) => (
                    <div key={f.name} title={f.name} style={{ width: `${(f.count / s.people) * 100}%`, background: genreColor(f.name) }} />
                  ))}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-zinc-300 mb-2">
                  {s.families.map((f) => (
                    <span key={f.name}>
                      <span className="inline-block size-2.5 rounded-full mr-1.5" style={{ background: genreColor(f.name) }} />
                      {f.name} {Math.round((f.count / s.people) * 100)}%
                    </span>
                  ))}
                </div>
                {s.genres.slice(0, 8).map((g) => (
                  <div key={g.name} className="flex items-center gap-3">
                    <span className="size-4 rounded-full shrink-0" style={{ background: genreColor(g.name) }} />
                    <span className="flex-1 text-lg font-bold truncate">{g.name}</span>
                    <span className="text-zinc-400">{Math.round((g.count / s.people) * 100)}%</span>
                  </div>
                ))}
                <p className="text-zinc-500 text-sm mt-2">Bar = genre families. Node colour = genre, size = minutes listened</p>
              </div>
            )}
          </div>
        )}
        <div className="flex gap-1.5 justify-center">
          {PANELS.map((p, i) => (
            <span key={p} className={`h-1.5 w-6 rounded-full ${i === panel ? "bg-pop" : "bg-white/20"}`} />
          ))}
        </div>
      </aside>
    </main>
  );
}
