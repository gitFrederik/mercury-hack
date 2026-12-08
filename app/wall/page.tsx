"use client";

import dynamic from "next/dynamic";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { genreColor } from "@/lib/colors";
import { twinAndNemesis } from "@/lib/match";
import type { Edge, RoomStats } from "@/lib/room";
import type { Profile } from "@/lib/types";

const Graph = dynamic(() => import("@/components/Graph"), { ssr: false });

type Room = { profiles: Profile[]; queue: { queued: number; parsing: number }; stats: RoomStats; edges: Edge[] };
type Toast = { key: string; text: string };

const noop = () => () => {};
const PANELS = ["wrapped", "artists", "superlatives", "genres"] as const;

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
            const items = fresh.map((p) => {
              const { twin } = twinAndNemesis(p, done);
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
    <main className="bg-aurora h-screen w-screen overflow-hidden grid grid-cols-[1fr_440px]">
      <section className="relative">
        <div className="absolute top-6 left-8 z-10 pointer-events-none">
          <h1 className="text-6xl font-black leading-none">
            Wrapped <span className="text-hot">Twins</span>
          </h1>
          <p className="text-zinc-300 mt-2 text-xl">
            {done.length} people · lines = shared taste
          </p>
        </div>
        {done.length > 0 ? (
          <Graph profiles={done} edges={room!.edges} />
        ) : (
          <div className="absolute inset-0 grid place-items-center text-3xl text-zinc-400">
            Scan the QR code to be the first →
          </div>
        )}
        <div className="absolute bottom-6 left-8 z-10 flex flex-col gap-2 pointer-events-none">
          {toasts.map((t) => (
            <div key={t.key} className="card px-5 py-3 text-xl font-semibold pop-in">
              {t.text}
            </div>
          ))}
        </div>
      </section>

      <aside className="border-l border-white/10 bg-black/30 p-7 flex flex-col gap-6 overflow-hidden">
        <div className="flex items-center gap-5">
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
          <div key={panel} className="card p-6 flex-1 pop-in overflow-hidden">
            {PANELS[panel] === "wrapped" && (
              <div className="flex flex-col gap-5">
                <p className="font-mono text-pop tracking-widest uppercase text-sm">Room Wrapped</p>
                <div>
                  <p className="text-zinc-400">Together this room listened</p>
                  <p className="text-6xl font-black text-sun">{s.years.toFixed(1)} years</p>
                  <p className="text-zinc-400">{s.totalMinutes.toLocaleString("en-US")} minutes of music</p>
                </div>
                <ul className="space-y-2 text-lg">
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
                {s.genres.slice(0, 8).map((g) => (
                  <div key={g.name} className="flex items-center gap-3">
                    <span className="size-4 rounded-full shrink-0" style={{ background: genreColor(g.name) }} />
                    <span className="flex-1 text-lg font-bold truncate">{g.name}</span>
                    <span className="text-zinc-400">{Math.round((g.count / s.people) * 100)}%</span>
                  </div>
                ))}
                <p className="text-zinc-500 text-sm mt-2">Node colour = genre, size = minutes listened</p>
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
