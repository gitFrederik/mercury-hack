import type { Profile } from "@/lib/types";

export function ProfileCard({ p, accent = "text-pop" }: { p: Profile; accent?: string }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm [&>*]:min-w-0">
      <div>
        <p className="text-zinc-400">Top Artists</p>
        <ol className="mt-1 space-y-0.5">
          {p.artists.map((a, i) => (
            <li key={i} className="font-semibold truncate">
              <span className={`${accent} mr-1.5`}>{i + 1}</span>
              {a}
            </li>
          ))}
        </ol>
      </div>
      <div>
        <p className="text-zinc-400">Top Songs</p>
        <ol className="mt-1 space-y-0.5">
          {p.songs.map((s, i) => (
            <li key={i} className="font-semibold truncate">
              <span className={`${accent} mr-1.5`}>{i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
      </div>
      <div>
        <p className="text-zinc-400">Minutes Listened</p>
        <p className={`text-2xl font-black ${accent}`}>{p.minutes?.toLocaleString("en-US") ?? "?"}</p>
      </div>
      <div>
        <p className="text-zinc-400">Top Genre</p>
        <p className={`text-xl font-black leading-tight break-words ${accent}`}>{p.genre ?? "?"}</p>
      </div>
    </div>
  );
}
