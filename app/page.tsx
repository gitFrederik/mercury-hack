"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { downscale } from "@/lib/client/image";

const noop = () => () => {};

export default function Upload() {
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastId = useSyncExternalStore(noop, () => localStorage.getItem("wt:last"), () => null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !nickname.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await downscale(file);
      const form = new FormData();
      form.append("nickname", nickname.trim());
      form.append("file", blob, blob === file ? file.name : "wrapped.jpg");
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "Upload failed");
      localStorage.setItem(`wt:${j.id}`, j.token);
      localStorage.setItem("wt:last", j.id);
      router.push(`/me/${j.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <main className="bg-aurora flex-1 flex flex-col items-center px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-md flex flex-col gap-6">
        <header className="pop-in">
          <p className="text-pop font-mono text-sm tracking-widest uppercase">Live at the hackathon</p>
          <h1 className="text-5xl sm:text-6xl font-black leading-none mt-2">
            Wrapped
            <br />
            <span className="text-hot">Twins</span>
          </h1>
          <p className="mt-4 text-zinc-300">
            Drop your Spotify Wrapped summary screenshot. We read it, find your music twin in this room, and your
            nemesis. You&apos;ll show up on the big screen.
          </p>
        </header>

        <form onSubmit={submit} className="card p-5 flex flex-col gap-4 pop-in">
          <label className="flex flex-col gap-2">
            <span className="text-sm text-zinc-400">Nickname (shown on the wall)</span>
            <input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={24}
              placeholder="e.g. bassboi"
              autoComplete="nickname"
              enterKeyHint="next"
              className="rounded-xl bg-black/40 border border-white/15 px-4 py-3 text-lg outline-none focus:border-pop"
            />
          </label>

          <label className="relative flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/20 min-h-48 cursor-pointer overflow-hidden hover:border-pop transition">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="preview" className="max-h-80 object-contain" />
            ) : (
              <>
                <span className="text-4xl">📸</span>
                <span className="font-semibold">Tap to choose your Wrapped screenshot</span>
                <span className="text-xs text-zinc-400">The summary card with Top Artists, Top Songs, Minutes, Genre</span>
              </>
            )}
            <input
              type="file"
              accept="image/*"
              className="absolute inset-0 opacity-0 cursor-pointer"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                setPreview(f ? URL.createObjectURL(f) : null);
              }}
            />
          </label>

          {error && <p className="text-hot text-sm">{error}</p>}

          <button
            disabled={busy || !file || !nickname.trim()}
            className="rounded-full bg-pop text-black font-bold text-lg py-4 disabled:opacity-40 active:scale-95 transition"
          >
            {busy ? "Uploading…" : "Find my twin →"}
          </button>
          {lastId && (
            <a href={`/me/${lastId}`} className="text-center text-sm text-zinc-300 underline py-1">
              Already uploaded? See your result
            </a>
          )}
          <p className="text-xs text-zinc-500 text-center">
            Parsed with the Mercura Parser API. Only your nickname and music stats are shown publicly.
          </p>
        </form>
      </div>
    </main>
  );
}
