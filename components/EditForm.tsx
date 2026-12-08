"use client";

import { useState } from "react";
import type { Profile } from "@/lib/types";

const five = (xs: string[]) => [...xs, "", "", "", "", ""].slice(0, 5);

export function EditForm({
  profile,
  token,
  onSaved,
  onCancel,
}: {
  profile: Profile;
  token: string;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const [artists, setArtists] = useState(five(profile.artists));
  const [songs, setSongs] = useState(five(profile.songs));
  const [minutes, setMinutes] = useState(profile.minutes ? String(profile.minutes) : "");
  const [genre, setGenre] = useState(profile.genre ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, artists, songs, minutes, genre }),
      });
      const j = await res.json().catch(() => ({}));
      setBusy(false);
      if (!res.ok) return setError(j.error ?? "Save failed. Try again.");
      onSaved();
    } catch {
      setBusy(false);
      setError("Network hiccup. Try again.");
    }
  }

  // text-base (16px) stops iOS Safari from zooming in on focus.
  const input = "w-full rounded-lg bg-black/40 border border-white/15 px-3 py-3 text-base outline-none focus:border-pop";
  const text = { autoCorrect: "off", autoCapitalize: "words", spellCheck: false, enterKeyHint: "next" } as const;
  return (
    <form onSubmit={save} className="flex flex-col gap-3 text-sm" data-noswipe>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>*]:min-w-0">
        <div className="flex flex-col gap-1.5">
          <p className="text-zinc-400">Top Artists</p>
          {artists.map((a, i) => (
            <input key={i} {...text} className={input} value={a} placeholder={`#${i + 1}`}
              aria-label={`Top artist #${i + 1}`} required={i === 0}
              onChange={(e) => setArtists(artists.map((x, j) => (j === i ? e.target.value : x)))} />
          ))}
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="text-zinc-400">Top Songs</p>
          {songs.map((s, i) => (
            <input key={i} {...text} className={input} value={s} placeholder={`#${i + 1}`}
              aria-label={`Top song #${i + 1}`}
              onChange={(e) => setSongs(songs.map((x, j) => (j === i ? e.target.value : x)))} />
          ))}
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-zinc-400">Minutes</span>
          <input className={input} inputMode="numeric" enterKeyHint="next" placeholder="e.g. 42,000" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-zinc-400">Top Genre</span>
          <input {...text} enterKeyHint="done" className={input} value={genre} onChange={(e) => setGenre(e.target.value)} />
        </label>
      </div>
      {error && <p role="alert" className="text-hot">{error}</p>}
      <div className="flex gap-2">
        <button disabled={busy} className="flex-1 rounded-full bg-pop text-black font-bold py-3 disabled:opacity-40">
          {busy ? "Saving…" : "Save"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="rounded-full border border-white/20 px-5 py-3">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
