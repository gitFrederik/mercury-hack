"use client";

import Link from "next/link";
import { useEffect } from "react";
import { clearEnter, useYouHref } from "@/lib/client/swipe";

/** Bottom tab bar on phones: "You" ⇄ "Room". Mirrors the swipe gesture so it's discoverable. */
export function MobileNav({ active }: { active: "you" | "room" }) {
  const you = useYouHref();
  useEffect(() => {
    // The slide-in class has been applied for this page; don't reuse it on the next plain navigation.
    const t = setTimeout(clearEnter, 400);
    return () => clearTimeout(t);
  }, []);

  const tab = (on: boolean) =>
    `flex-1 rounded-full py-2.5 text-center text-sm font-bold transition ${on ? "bg-white text-black" : "text-zinc-300"}`;

  return (
    <nav
      data-noswipe
      className="lg:hidden fixed inset-x-0 bottom-0 z-40 flex justify-center px-5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pointer-events-none"
    >
      <div className="pointer-events-auto flex w-full max-w-xs items-center gap-1 rounded-full border border-white/15 bg-black/70 p-1 backdrop-blur-xl shadow-lg shadow-black/50">
        <Link href={you} replace className={tab(active === "you")} aria-current={active === "you" ? "page" : undefined}>
          You
        </Link>
        <Link href="/wall" replace className={tab(active === "room")} aria-current={active === "room" ? "page" : undefined}>
          Room
        </Link>
      </div>
    </nav>
  );
}
