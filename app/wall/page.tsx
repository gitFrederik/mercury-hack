"use client";

import dynamic from "next/dynamic";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { MobileNav } from "@/components/MobileNav";
import { useEnterClass, useIsMobile, useSwipeNav, useYouHref } from "@/lib/client/swipe";
import { genreColor } from "@/lib/colors";
import { buildContext, twinAndNemesis } from "@/lib/match";
import type { Edge, RoomStats } from "@/lib/room";
import type { Profile } from "@/lib/types";

const Graph = dynamic(() => import("@/components/Graph"), { ssr: false });

type Room = { profiles: Profile[]; queue: { queued: number; parsing: number }; stats: RoomStats; edges: Edge[] };
type Toast = { key: string; text: string };
type PanelId = "wrapped" | "artists" | "duos" | "superlatives" | "leaderboard" | "genres";

const noop = () => () => {};
const PANELS: PanelId[] = ["wrapped", "artists", "duos", "superlatives", "leaderboard", "genres"];
const ROTATE_MS = 12000;

function useRoom() {
  const [room, setRoom] = useState<Room | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  // Start at 0 and read the clock only in effects: Date.now() during render breaks the prerender.
  const [lastOk, setLastOk] = useState(0);
  const [now, setNow] = useState(0);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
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
            setToasts((t) => [...items, ...t].slice(0, 3));
            for (const it of items)
              timers.push(setTimeout(() => setToasts((t) => t.filter((x) => x.key !== it.key)), 8000));
          }
        }
        seen.current = new Set(done.map((p) => p.id));
        setRoom(r);
        setLastOk(Date.now());
      } catch {}
    }
    const first = setTimeout(() => {
      setLastOk((t) => t || Date.now()); // the 10s staleness window starts at mount
      load();
    }, 0);
    const t = setInterval(load, 2000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(t);
      clearInterval(tick);
      timers.forEach(clearTimeout);
    };
  }, []);

  return { room, toasts, stale: now - lastOk > 10000 };
}

export default function Wall() {
  const data = useRoom();
  const mobile = useIsMobile();
  return mobile ? <MobileWall {...data} /> : <ProjectorWall {...data} />;
}

type Data = ReturnType<typeof useRoom>;

function ProjectorWall({ room, toasts, stale }: Data) {
  const url = useSyncExternalStore(
    noop,
    () => process.env.NEXT_PUBLIC_PUBLIC_URL || window.location.origin,
    () => "",
  );
  const [panel, setPanel] = useState(0);
  useEffect(() => {
    const rot = setInterval(() => setPanel((p) => p + 1), ROTATE_MS);
    return () => clearInterval(rot);
  }, []);

  const done = room?.profiles.filter((p) => p.status === "done") ?? [];
  const pending = room?.profiles.filter((p) => p.status === "queued" || p.status === "parsing") ?? [];
  const s = room?.stats;
  const active = PANELS.filter(
    (p) =>
      (p !== "superlatives" || (s?.superlatives.length ?? 0) > 0) &&
      (p !== "duos" || (s?.duos.length ?? 0) > 0) &&
      (p !== "leaderboard" || (s?.leaderboard.length ?? 0) > 0),
  );
  const current = active[panel % active.length];
  const host = url.replace(/^https?:\/\//, "");

  return (
    <main className="wall-root bg-aurora h-screen w-screen overflow-hidden grid grid-cols-[1fr_26rem]">
      <section className="relative">
        <div className="absolute top-6 left-8 z-10 pointer-events-none">
          <h1 className="text-6xl font-black leading-none">
            Wrapped <span className="text-hot">Twins</span>
          </h1>
          <p className="text-zinc-200 mt-2 text-xl">
            <span className="text-pop text-4xl font-black">{done.length}</span> people · solid line = shared artist/song ·
            dashed = similar taste
          </p>
        </div>
        {done.length > 0 ? (
          <Graph profiles={done} edges={room!.edges} />
        ) : (
          <div className="absolute inset-0 grid place-items-center">
            <div className="flex flex-col items-center gap-6">
              <div className="bg-white p-6 rounded-3xl">{url && <QRCodeSVG value={url} level="L" size={480} />}</div>
              <p className="text-5xl font-black">
                Be the first node. <span className="text-pop">Scan now.</span>
              </p>
            </div>
          </div>
        )}
        <div className="absolute bottom-6 left-8 z-10 flex flex-col gap-2 pointer-events-none">
          {toasts.map((t, i) => (
            <div
              key={t.key}
              className={`card px-6 py-4 font-black pop-in ${i === 0 ? "text-4xl bg-black/70 border-pop/60" : "text-2xl opacity-70"}`}
            >
              {t.text}
            </div>
          ))}
        </div>
        {stale && (
          <div className="absolute top-6 right-8 z-20 rounded-full bg-red-500/90 px-5 py-2 text-xl font-bold animate-pulse">
            Reconnecting…
          </div>
        )}
      </section>

      <aside className="border-l border-white/10 bg-black/30 p-6 flex flex-col gap-5 overflow-hidden">
        {done.length > 0 && (
          <div className="flex flex-col items-center gap-2">
            <div className="bg-white p-3 rounded-3xl w-full">
              {url && (
                <QRCodeSVG value={url} level="L" marginSize={0} size={512} style={{ width: "100%", height: "auto" }} />
              )}
            </div>
            <p className="text-2xl font-black text-center leading-tight">Scan & drop your Wrapped</p>
            <p className="text-lg text-zinc-200 font-mono break-all text-center">{host}</p>
          </div>
        )}

        {pending.length > 0 && (
          <div className="card p-4">
            <p className="text-base text-zinc-300 mb-2">
              Mercura is reading {room!.queue.parsing} · {room!.queue.queued} in line
            </p>
            <div className="flex flex-wrap gap-2">
              {pending.slice(0, 10).map((p) => (
                <span
                  key={p.id}
                  className={`px-3 py-1 rounded-full text-base ${p.status === "parsing" ? "bg-pop/20 text-pop animate-pulse" : "bg-white/10"}`}
                >
                  {p.nickname}
                </span>
              ))}
            </div>
          </div>
        )}

        {s && s.people > 0 && (
          <>
            <div key={panel} className="card p-6 flex-1 pop-in overflow-hidden">
              <Panel id={current} s={s} limit={5} />
            </div>
            <div key={`p${panel}`} className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden shrink-0">
              <div className="h-full bg-pop panel-progress" />
            </div>
          </>
        )}
      </aside>
    </main>
  );
}

const SLIDES = ["graph", ...PANELS] as const;
const SLIDE_LABEL: Record<(typeof SLIDES)[number], string> = {
  graph: "Graph",
  wrapped: "Wrapped",
  artists: "Artists",
  duos: "Duos",
  superlatives: "Awards",
  leaderboard: "Minutes",
  genres: "Genres",
};

/** Phone layout: horizontal swipe pager over the graph and each stats panel. Swiping right off the first slide goes back to "You". */
function MobileWall({ room, toasts, stale }: Data) {
  const you = useYouHref();
  const enter = useEnterClass();
  const pager = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);
  const swipeRef = useSwipeNav<HTMLElement>({
    right: you,
    canRight: () => (pager.current?.scrollLeft ?? 0) <= 4,
  });

  const done = room?.profiles.filter((p) => p.status === "done") ?? [];
  const s = room?.stats;

  const go = (i: number) => {
    const el = pager.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  return (
    <main ref={swipeRef} className={`bg-aurora h-dvh w-full overflow-hidden flex flex-col ${enter}`}>
      <header className="px-5 pt-[max(1rem,env(safe-area-inset-top))] flex items-end justify-between gap-3">
        <h1 className="text-3xl font-black leading-none">
          Wrapped <span className="text-hot">Twins</span>
        </h1>
        <p className="text-sm text-zinc-300">
          <span className="text-pop text-xl font-black">{done.length}</span> people
        </p>
      </header>

      <div role="tablist" className="flex gap-1 px-4 pt-3 overflow-x-auto no-scrollbar" data-noswipe>
        {SLIDES.map((id, i) => (
          <button
            key={id}
            role="tab"
            aria-selected={i === idx}
            onClick={() => go(i)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-bold transition ${
              i === idx ? "bg-pop text-black" : "bg-white/10 text-zinc-300"
            }`}
          >
            {SLIDE_LABEL[id]}
          </button>
        ))}
      </div>

      {stale && <p className="mx-5 mt-2 rounded-full bg-red-500/90 px-3 py-1 text-center text-xs font-bold">Reconnecting…</p>}

      <div
        ref={pager}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIdx(Math.round(el.scrollLeft / el.clientWidth));
        }}
        className="flex-1 min-h-0 flex overflow-x-auto overflow-y-hidden snap-x snap-mandatory no-scrollbar overscroll-x-contain"
      >
        {SLIDES.map((id) => (
          <section key={id} className="w-full shrink-0 snap-center snap-always h-full px-4 pt-3 pb-28 overflow-y-auto">
            {id === "graph" ? (
              <div className="relative h-full card overflow-hidden">
                {done.length > 0 ? (
                  // pointer-events-none: the canvas must not swallow horizontal swipes
                  <div className="absolute inset-0 pointer-events-none">
                    <Graph profiles={done} edges={room!.edges} compact />
                  </div>
                ) : (
                  <p className="absolute inset-0 grid place-items-center text-zinc-400">Nobody here yet</p>
                )}
                <div className="absolute bottom-3 inset-x-3 flex flex-col gap-1.5">
                  {toasts.slice(0, 2).map((t) => (
                    <div key={t.key} className="rounded-xl bg-black/70 px-3 py-2 text-sm font-semibold pop-in">
                      {t.text}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="card p-5">
                {s && s.people > 0 ? <Panel id={id} s={s} limit={10} /> : <p className="text-zinc-400">Waiting for people…</p>}
              </div>
            )}
          </section>
        ))}
      </div>
      <MobileNav active="room" />
    </main>
  );
}

function Panel({ id, s, limit }: { id: PanelId; s: RoomStats; limit: number }) {
  const label = "font-mono text-pop tracking-widest uppercase text-sm";
  if (id === "wrapped")
    return (
      <div className="flex flex-col gap-5">
        <p className={label}>Room Wrapped</p>
        <div>
          <p className="text-zinc-300">Together this room listened</p>
          <p className="text-6xl font-black text-sun">{s.years.toFixed(1)} years</p>
          <p className="text-zinc-300">{s.totalMinutes.toLocaleString("en-US")} minutes of music</p>
        </div>
        <p className="text-zinc-300 -mt-2">{s.distinctArtists} different artists in the room</p>
        <ul className="space-y-2 text-lg">
          {s.funFacts.map((f) => (
            <li key={f}>✦ {f}</li>
          ))}
        </ul>
      </div>
    );
  if (id === "artists")
    return (
      <div className="flex flex-col gap-3">
        <p className={label}>Room Top Artists</p>
        {s.topArtists.slice(0, limit).map((a, i) => (
          <div key={a.name} className="flex items-center gap-3">
            <span className="w-6 text-zinc-400 font-bold">{i + 1}</span>
            <div className="flex-1 min-w-0">
              <div className="flex justify-between gap-2 text-lg font-bold">
                <span className="truncate">{a.name}</span>
                <span className="text-zinc-300 text-base shrink-0">{a.count}×</span>
              </div>
              <div className="h-2 rounded bg-white/10">
                <div className="h-full rounded bg-pop" style={{ width: `${(a.weight / s.topArtists[0].weight) * 100}%` }} />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  if (id === "duos")
    return (
      <div className="flex flex-col gap-3">
        <p className={label}>Artists that go together</p>
        {s.duos.length === 0 && <p className="text-zinc-400">Need a few more people…</p>}
        {s.duos.slice(0, limit).map((d) => (
          <div key={d.a + d.b} className="flex items-center gap-3">
            <p className="flex-1 text-lg font-bold min-w-0 truncate">
              {d.a} <span className="text-hot">+</span> {d.b}
            </p>
            <span className="text-zinc-300 shrink-0">{d.count} fans</span>
          </div>
        ))}
        <p className="text-zinc-400 text-base mt-2">Same people love both. That&apos;s how dashed lines are made.</p>
      </div>
    );
  if (id === "leaderboard")
    return (
      <div className="flex flex-col gap-3">
        <p className={label}>Minutes leaderboard</p>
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
    );
  if (id === "superlatives")
    return (
      <div className="flex flex-col gap-4">
        <p className={label}>Superlatives</p>
        {s.superlatives.length === 0 && <p className="text-zinc-400">Need a few more people…</p>}
        {s.superlatives.map((x) => (
          <div key={x.title} className="flex gap-3 items-start">
            <span className="text-3xl">{x.emoji}</span>
            <div className="min-w-0">
              <p className="text-zinc-300 text-base">{x.title}</p>
              <p className="text-xl font-black break-words">{x.who}</p>
              <p className="text-zinc-300 text-base">{x.detail}</p>
            </div>
          </div>
        ))}
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      <p className={label}>Genres in the room</p>
      <div className="flex h-4 rounded-full overflow-hidden mb-2">
        {s.families.map((f) => (
          <div key={f.name} title={f.name} style={{ width: `${(f.count / s.people) * 100}%`, background: genreColor(f.name) }} />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-base text-zinc-300 mb-2">
        {s.families.map((f) => (
          <span key={f.name}>
            <span className="inline-block size-2.5 rounded-full mr-1.5" style={{ background: genreColor(f.name) }} />
            {f.name} {Math.round((f.count / s.people) * 100)}%
          </span>
        ))}
      </div>
      {s.genres.slice(0, limit).map((g) => (
        <div key={g.name} className="flex items-center gap-3">
          <span className="size-4 rounded-full shrink-0" style={{ background: genreColor(g.name) }} />
          <span className="flex-1 text-lg font-bold truncate">{g.name}</span>
          <span className="text-zinc-300">{Math.round((g.count / s.people) * 100)}%</span>
        </div>
      ))}
      <p className="text-zinc-400 text-base mt-2">Bar = genre families. Node colour = genre, size = minutes listened</p>
    </div>
  );
}
