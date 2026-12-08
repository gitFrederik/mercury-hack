"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MobileNav } from "@/components/MobileNav";
import { downscale } from "@/lib/client/image";
import { useEnterClass, useSwipeNav, useYouHref } from "@/lib/client/swipe";

export default function Upload() {
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [stage, setStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const swipeRef = useSwipeNav<HTMLElement>({ left: "/wall" });
  const enter = useEnterClass();
  const you = useYouHref();
  const busy = stage !== null;

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const missing = !nickname.trim() ? "Add a nickname ↑" : !file ? "Add your Wrapped screenshot ↑" : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !nickname.trim()) {
      if (nickname.trim()) fileRef.current?.click();
      return;
    }
    setError(null);
    try {
      setStage("Shrinking image…");
      let blob: Blob;
      try {
        blob = await downscale(file);
      } catch {
        throw new Error("Couldn't read that image. Use a PNG or JPG screenshot.");
      }
      const form = new FormData();
      form.append("nickname", nickname.trim());
      form.append("file", blob, blob === file ? file.name : "wrapped.jpg");
      setStage("Sending to the dancefloor…");
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          j.error ?? (res.status === 413 ? "That image is too big. Try a screenshot instead." : "Upload hiccup. Tap to try again."),
        );
      }
      setStage("Finding your twin…");
      localStorage.setItem(`wt:${j.id}`, j.token);
      localStorage.setItem("wt:last", j.id);
      router.push(`/me/${j.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStage(null);
    }
  }

  return (
    <main
      ref={swipeRef}
      className={`bg-aurora flex-1 flex flex-col items-center px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-28 lg:pb-10 ${enter}`}
    >
      <div className="w-full max-w-md flex flex-col gap-6">
        <header className="pop-in">
          <p className="text-pop font-mono text-sm tracking-widest uppercase">Live at the hackathon</p>
          <h1 className="text-5xl sm:text-6xl font-black leading-none mt-2">
            Wrapped
            <br />
            <span className="text-hot">Twins</span>
          </h1>
          <p className="mt-4 text-zinc-300">
            Upload your Spotify Wrapped summary. We find your music twin in this room, and your nemesis.
          </p>
        </header>

        {you !== "/" && (
          <Link href={you} className="card p-4 text-center font-bold text-pop pop-in">
            You&apos;re already in → see your twin
          </Link>
        )}

        <form onSubmit={submit} aria-busy={busy} className="card p-5 flex flex-col gap-4 pop-in" style={{ animationDelay: "100ms" }}>
          <fieldset disabled={busy} className="contents">
            <label className="flex flex-col gap-2">
              <span className="text-sm text-zinc-400">Nickname (shown on the wall)</span>
              <input
                name="nickname"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={24}
                placeholder="e.g. bassboi"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint={file ? "go" : "next"}
                className="rounded-xl bg-black/40 border border-white/15 px-4 py-3 text-lg outline-none focus:border-pop focus-visible:ring-2 focus-visible:ring-pop/50"
              />
            </label>

            <label
              className={`relative flex flex-col items-center justify-center gap-2 rounded-2xl border-2 min-h-36 p-4 cursor-pointer overflow-hidden transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-pop ${
                preview ? "border-solid border-pop" : "border-dashed border-white/20 hover:border-pop"
              }`}
            >
              {preview ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={preview} alt="Your selected Wrapped screenshot" className="max-h-56 object-contain pop-in" />
                  <span className="absolute bottom-2 right-2 rounded-full bg-black/75 px-3 py-1 text-xs font-semibold">
                    ✓ Looks good · tap to change
                  </span>
                </>
              ) : (
                <>
                  <span className="text-4xl">📸</span>
                  <span className="font-semibold">Tap to pick your Wrapped summary</span>
                  <ol id="wrapped-help" className="text-xs text-zinc-400 text-left list-decimal pl-4 space-y-0.5">
                    <li>
                      Spotify → <b>Wrapped</b> → swipe to the <b>last card</b> (Top Artists, Top Songs, Minutes)
                    </li>
                    <li>
                      Tap <b>Share</b> → <b>Save image</b>, or just screenshot it
                    </li>
                  </ol>
                </>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                aria-describedby="wrapped-help"
                className="absolute inset-0 opacity-0 cursor-pointer"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return; // keep the previous pick when the picker is cancelled
                  setFile(f);
                  setPreview(URL.createObjectURL(f));
                  setError(null);
                }}
              />
            </label>
          </fieldset>

          {error && (
            <p role="alert" className="text-hot text-sm">
              {error}
            </p>
          )}

          <button
            disabled={busy || !!missing}
            className={`rounded-full bg-pop text-black font-bold text-lg py-4 min-h-14 active:scale-95 transition disabled:bg-white/10 disabled:text-zinc-400 disabled:active:scale-100 ${
              busy ? "animate-pulse" : !missing ? "shadow-[0_0_30px_rgba(30,215,96,.5)]" : ""
            }`}
          >
            {stage ?? missing ?? "Find my twin →"}
          </button>
          <p className="text-xs text-zinc-400 text-center">
            Parsed with the Mercura Parser API. Only your nickname and music stats are shown publicly.
          </p>
        </form>

        <Link
          href="/wall"
          className="card flex items-center justify-between gap-3 px-5 py-4 min-h-14 font-semibold active:scale-95 transition pop-in"
        >
          <span>
            <span className="block">Just looking? See the live dashboard</span>
            <span className="block text-xs font-normal text-zinc-400">Room stats, taste graph and superlatives, no upload needed</span>
          </span>
          <span className="text-pop text-xl" aria-hidden>→</span>
        </Link>
      </div>
      <MobileNav active="you" />
    </main>
  );
}
