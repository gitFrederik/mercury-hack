"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { EditForm } from "@/components/EditForm";
import { ProfileCard } from "@/components/ProfileCard";
import type { PersonalStats } from "@/lib/stats";
import type { Match, Profile } from "@/lib/types";

type Data = {
  profile: Profile;
  queuePosition: number;
  parsingNow: number;
  roomSize: number;
  twin: Match | null;
  nemesis: Match | null;
  matches: Match[];
  stats: PersonalStats | null;
};

const PARSE_SECONDS = 17;
const noop = () => () => {};

export default function MeView() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Data | null>(null);
  // Only a 404 is fatal (profile deleted). Anything else is treated as transient.
  const [fatal, setFatal] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [editing, setEditing] = useState(false);
  // Request sequencing: a slow, older response must never overwrite a newer one.
  const sent = useRef(0);
  const applied = useRef(0);
  const token = useSyncExternalStore(
    noop,
    () => localStorage.getItem(`wt:${id}`),
    () => null,
  );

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

  const { profile, twin, nemesis, stats } = data;

  return (
    <Shell>
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-zinc-400 text-sm">Hey</p>
          <h1 className="text-4xl font-black truncate">{profile.nickname}</h1>
          {offline && <p className="text-xs text-zinc-500 mt-1">Connection lost, reconnecting…</p>}
        </div>
        {profile.status === "done" && <ShareButton />}
      </header>

      {profile.status === "queued" && (
        <div className="card p-5 pop-in">
          <Spinner label={`You're #${data.queuePosition} in line`} />
          <p className="text-zinc-400 text-sm mt-3">
            Mercura reads 2 screenshots at a time. About{" "}
            {Math.ceil(data.queuePosition / 2) * PARSE_SECONDS + PARSE_SECONDS}s to go. Keep this page open.
          </p>
        </div>
      )}
      {profile.status === "parsing" && (
        <div className="card p-5 pop-in">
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
          {data.roomSize < 2 ? (
            <div className="card p-5"><Spinner label="You're the first one here. Waiting for others…" /></div>
          ) : (
            twin && <MatchCard kind="twin" m={twin} />
          )}

          {stats && stats.roomSize >= 2 && <StatTiles s={stats} />}
          {stats && stats.badges.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {stats.badges.map((b) => (
                <span key={b.label} className="card px-3 py-2 text-sm">{b.emoji} {b.label}</span>
              ))}
            </div>
          )}

          {stats && stats.roomSize >= 2 && <Crews s={stats} />}

          {data.matches.length > 0 && (
            <section className="card p-4 pop-in">
              <h2 className="font-bold mb-2">More matches</h2>
              <ul className="divide-y divide-white/10">
                {data.matches.map((m, i) => (
                  <li key={m.profile.id} className="py-3 flex items-center gap-3">
                    <span className="text-zinc-500 w-5 text-sm">#{i + 2}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold truncate">{m.profile.nickname}</p>
                      <p className="text-xs text-zinc-400 truncate">{reasons(m)[0] ?? m.profile.genre}</p>
                    </div>
                    <span className="text-pop font-black text-xl tabular-nums">{Math.round(m.pair.score * 100)}%</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {nemesis && <MatchCard kind="nemesis" m={nemesis} />}

          <section className="card p-4 pop-in">
            <div className="flex items-center justify-between mb-3 gap-2">
              <h2 className="font-bold">Your Wrapped</h2>
              {token && !editing && (
                <button onClick={() => setEditing(true)} className="text-xs text-zinc-400 underline py-2">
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

          <p className="text-center text-xs text-zinc-500">
            Compared against {Math.max(0, data.roomSize - 1)} others. Updates live as more people join.
          </p>
        </>
      )}
      <div className="flex justify-center gap-5 text-sm text-zinc-400">
        <Link href="/wall" className="underline py-2">Live wall</Link>
        <Link href="/" className="underline py-2">Upload another</Link>
      </div>
    </Shell>
  );
}

function reasons(m: Match): string[] {
  const out: string[] = [];
  for (const s of m.pair.sharedArtists) out.push(`You both have ${s.name} (#${s.rankA} vs #${s.rankB})`);
  for (const s of m.pair.sharedSongs) out.push(`Same song: ${s.name}`);
  for (const s of m.pair.similarArtists) out.push(`Your ${s.mine} ≈ their ${s.theirs} (same fans here)`);
  if (out.length === 0 && m.pair.genre >= 0.7) out.push(`Same vibe: ${m.profile.genre}`);
  return out;
}

function MatchCard({ kind, m }: { kind: "twin" | "nemesis"; m: Match }) {
  const twin = kind === "twin";
  const pct = Math.round(m.pair.score * 100);
  const why = reasons(m);
  const nothingShared = m.pair.sharedArtists.length === 0 && m.pair.sharedSongs.length === 0;
  return (
    <section className={`card p-5 pop-in border-2 ${twin ? "border-pop/60" : "border-hot/60"}`}>
      <p className={`font-mono text-xs tracking-widest uppercase ${twin ? "text-pop" : "text-hot"}`}>
        {twin ? "Your Spotify Twin" : "Your Nemesis"}
      </p>
      <div className="flex items-end justify-between gap-3 mt-1">
        <h3 className="text-3xl font-black truncate min-w-0">{m.profile.nickname}</h3>
        <p className={`text-5xl font-black tabular-nums ${twin ? "text-pop" : "text-hot"}`}>{pct}%</p>
      </div>
      <div className="mt-3 text-sm text-zinc-300 space-y-1.5">
        {twin ? (
          why.length > 0 ? (
            why.slice(0, 4).map((r) => <p key={r}>🎧 {r}</p>)
          ) : (
            <p>No shared artists, but the closest vibe in the room ({m.profile.genre}).</p>
          )
        ) : (
          <>
            <p>
              {nothingShared ? "Zero overlap." : "Barely any overlap."} They listen to{" "}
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

function StatTiles({ s }: { s: PersonalStats }) {
  const tiles: { big: string; small: string; color: string }[] = [];
  if (s.minutes)
    tiles.push({
      big: `#${s.minutes.rank}`,
      small: `of ${s.minutes.of} by minutes · more than ${s.minutes.beatPct}% of the room`,
      color: "text-sun",
    });
  tiles.push({ big: `${s.connections}`, small: `people share an artist or song with you (${s.connectedPct}%)`, color: "text-pop" });
  tiles.push({ big: `${s.mainstream}%`, small: "mainstream score: how common your artists are here", color: "text-ice" });
  if (s.genre)
    tiles.push({
      big: `${s.genre.same + 1}`,
      small:
        s.genre.family && s.genre.familyCount > s.genre.same
          ? `${s.genre.name} fans here · ${s.genre.familyCount + 1} in ${s.genre.family}`
          : `${s.genre.name} fans here (incl. you)`,
      color: "text-hot",
    });
  return (
    <div className="grid grid-cols-2 gap-3">
      {tiles.map((t) => (
        <div key={t.small} className="card p-4 pop-in min-w-0">
          <p className={`text-3xl font-black tabular-nums ${t.color}`}>{t.big}</p>
          <p className="text-xs text-zinc-400 mt-1 leading-snug">{t.small}</p>
        </div>
      ))}
    </div>
  );
}

function Crews({ s }: { s: PersonalStats }) {
  return (
    <section className="card p-4 pop-in">
      <h2 className="font-bold">Your artist crews</h2>
      <p className="text-xs text-zinc-400 mb-3">Who else in the room has your artists</p>
      <ul className="space-y-3">
        {s.crews.map((c) => (
          <li key={c.artist} className="min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-semibold truncate">
                <span className="text-pop mr-1.5">{c.rank}</span>
                {c.artist}
              </p>
              <span className="text-xs text-zinc-400 shrink-0">
                {c.others.length === 0 ? "only you 🕵️" : `+${c.others.length}`}
              </span>
            </div>
            {c.others.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {c.others.slice(0, 8).map((o) => (
                  <span key={o} className="text-xs bg-white/10 rounded-full px-2.5 py-1">{o}</span>
                ))}
                {c.others.length > 8 && <span className="text-xs text-zinc-400 py-1">+{c.others.length - 8} more</span>}
              </div>
            )}
          </li>
        ))}
      </ul>
      {s.alsoLove.length > 0 && (
        <div className="mt-4 pt-3 border-t border-white/10 space-y-1.5 text-sm">
          <p className="text-xs text-zinc-400">Discover from your crews</p>
          {s.alsoLove.map((a) => (
            <p key={a.artist}>
              ✨ {a.artist} fans here also love <b>{a.suggestion}</b>
              <span className="text-zinc-400"> ({a.fans})</span>
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

function ShareButton() {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: "My Wrapped Twin", url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }
    } catch {}
  }
  return (
    <button onClick={share} className="shrink-0 rounded-full border border-white/20 px-4 py-2 text-sm active:scale-95">
      {copied ? "Copied" : "Share"}
    </button>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="bg-aurora flex-1 flex flex-col items-center px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-md min-w-0 flex flex-col gap-4">{children}</div>
    </main>
  );
}

function Spinner({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="size-5 shrink-0 rounded-full border-2 border-pop border-t-transparent animate-spin" />
      <span className="font-semibold">{label}</span>
    </div>
  );
}
