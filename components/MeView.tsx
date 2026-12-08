"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { EditForm } from "@/components/EditForm";
import { ProfileCard } from "@/components/ProfileCard";
import type { Match, Profile } from "@/lib/types";

type Data = {
  profile: Profile;
  queuePosition: number;
  parsingNow: number;
  roomSize: number;
  twin: Match | null;
  nemesis: Match | null;
};

const PARSE_SECONDS = 17;
const noop = () => () => {};

export default function MeView() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Data | null>(null);
  // Only a 404 is fatal (profile deleted). Anything else is treated as transient.
  const [fatal, setFatal] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const token = useSyncExternalStore(
    noop,
    () => localStorage.getItem(`wt:${id}`),
    () => null,
  );
  const [editing, setEditing] = useState(false);
  // Request sequencing: a slow, older response must never overwrite a newer one.
  const sent = useRef(0);
  const applied = useRef(0);

  const load = useCallback(async () => {
    if (typeof document !== "undefined" && document.hidden) return;
    const seq = ++sent.current;
    try {
      const res = await fetch(`/api/profile/${id}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      const j = await res.json().catch(() => null);
      if (seq < applied.current) return;
      applied.current = seq;
      if (res.ok && j?.profile) {
        setData(j);
        setFatal(null);
        setOffline(false);
      } else if (res.status === 404) {
        setFatal(j?.error ?? "Not found");
      } else {
        setOffline(true);
      }
    } catch {
      // Network error, timeout or abort: keep the last good data and retry on the next tick.
      if (seq >= applied.current) setOffline(true);
    }
  }, [id]);

  const status = data?.profile.status;
  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, status === "done" ? 5000 : 2000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load, status]);

  // Phones pause timers when locked or backgrounded: refresh right away on return.
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) load();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [load]);

  if (fatal) return <Shell><p className="text-hot">{fatal}</p></Shell>;
  if (!data) return <Shell><Spinner label={offline ? "Reconnecting…" : "Loading…"} /></Shell>;

  const { profile, twin, nemesis } = data;

  return (
    <Shell>
      <header>
        <p className="text-zinc-400 text-sm">Hey</p>
        <h1 className="text-4xl font-black">{profile.nickname}</h1>
        {offline && <p className="text-xs text-zinc-500 mt-1">Connection lost, reconnecting…</p>}
      </header>

      {profile.status === "queued" && (
        <div className="card p-6 pop-in">
          <Spinner label={`You're #${data.queuePosition} in line`} />
          <p className="text-zinc-400 text-sm mt-3">
            Mercura reads 2 screenshots at a time. About{" "}
            {Math.ceil(data.queuePosition / 2) * PARSE_SECONDS + PARSE_SECONDS}s to go.
          </p>
        </div>
      )}
      {profile.status === "parsing" && (
        <div className="card p-6 pop-in">
          <Spinner label="Mercura is reading your Wrapped…" />
          <p className="text-zinc-400 text-sm mt-3">Usually takes 15 to 20 seconds.</p>
        </div>
      )}
      {profile.status === "failed" && (
        <div className="card p-5 pop-in flex flex-col gap-4">
          <p className="text-hot font-semibold">We couldn&apos;t read that image ({profile.error}).</p>
          {token ? (
            <>
              <p className="text-sm text-zinc-300">Type it in instead, takes 30 seconds:</p>
              <EditForm profile={profile} token={token} onSaved={load} />
            </>
          ) : (
            <Link href="/" className="underline">Try another screenshot</Link>
          )}
        </div>
      )}

      {profile.status === "done" && (
        <>
          <section className="card p-5 pop-in">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-lg">Your Wrapped</h2>
              {token && !editing && (
                <button onClick={() => setEditing(true)} className="text-xs text-zinc-400 underline">
                  Something wrong? Fix it
                </button>
              )}
            </div>
            {editing && token ? (
              <EditForm profile={profile} token={token}
                onSaved={() => { setEditing(false); load(); }} onCancel={() => setEditing(false)} />
            ) : (
              <ProfileCard p={profile} />
            )}
          </section>

          {data.roomSize < 2 ? (
            <div className="card p-5"><Spinner label="You're the first one here. Waiting for others…" /></div>
          ) : (
            <>
              {twin && <MatchCard kind="twin" m={twin} />}
              {nemesis && <MatchCard kind="nemesis" m={nemesis} />}
              <p className="text-center text-xs text-zinc-500">
                Compared against {data.roomSize - 1} others. Updates live as more people join.
              </p>
            </>
          )}
        </>
      )}
      <Link href="/wall" className="text-center text-sm text-zinc-400 underline">See the live wall</Link>
    </Shell>
  );
}

function MatchCard({ kind, m }: { kind: "twin" | "nemesis"; m: Match }) {
  const twin = kind === "twin";
  const pct = Math.round(m.pair.score * 100);
  const shared = [...m.pair.sharedArtists, ...m.pair.sharedSongs];
  return (
    <section className={`card p-5 pop-in border-2 ${twin ? "border-pop/60" : "border-hot/60"}`}>
      <p className={`font-mono text-xs tracking-widest uppercase ${twin ? "text-pop" : "text-hot"}`}>
        {twin ? "Your Spotify Twin" : "Your Nemesis"}
      </p>
      <div className="flex items-end justify-between mt-1">
        <h3 className="text-3xl font-black truncate min-w-0">{m.profile.nickname}</h3>
        <p className={`text-5xl font-black ${twin ? "text-pop" : "text-hot"}`}>{pct}%</p>
      </div>
      <div className="mt-3 text-sm text-zinc-300 space-y-1">
        {twin ? (
          shared.length > 0 ? (
            shared.slice(0, 4).map((s) => (
              <p key={s.name}>
                🎧 You both have <b>{s.name}</b> (#{s.rankA} vs #{s.rankB})
              </p>
            ))
          ) : (
            <p>No shared artists, but similar vibe ({m.profile.genre}).</p>
          )
        ) : (
          <>
            <p>
              {shared.length === 0 ? "Zero overlap." : "Barely any overlap."} They listen to{" "}
              <b>{m.profile.artists.slice(0, 2).join(" & ")}</b>.
            </p>
            <p>Their top genre: <b>{m.profile.genre}</b>. Go say hi anyway.</p>
          </>
        )}
      </div>
      <div className="mt-4 grid grid-cols-4 gap-2 text-center text-[11px] text-zinc-400">
        {(["artists", "songs", "genre", "minutes"] as const).map((k) => (
          <div key={k}>
            <div className="h-1.5 rounded bg-white/10 overflow-hidden">
              <div className={twin ? "bg-pop h-full" : "bg-hot h-full"} style={{ width: `${m.pair[k] * 100}%` }} />
            </div>
            <p className="mt-1">{k}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="bg-aurora flex-1 flex flex-col items-center px-5 py-10">
      <div className="w-full max-w-md min-w-0 flex flex-col gap-5">{children}</div>
    </main>
  );
}

function Spinner({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="size-5 rounded-full border-2 border-pop border-t-transparent animate-spin" />
      <span className="font-semibold">{label}</span>
    </div>
  );
}
