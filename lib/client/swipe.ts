"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";

const noop = () => () => {};

/** Where "You" lives: your result page if you've uploaded on this phone, else the upload page. */
export function useYouHref() {
  return useSyncExternalStore(
    noop,
    () => {
      const id = localStorage.getItem("wt:last");
      return id ? `/me/${id}` : "/";
    },
    () => "/",
  );
}

export function useIsMobile() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(max-width: 1023px)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(max-width: 1023px)").matches,
    () => false,
  );
}

type Opts = {
  /** Route to open when swiping left (content moves left, next view comes from the right). */
  left?: string;
  /** Route to open when swiping right. */
  right?: string;
  /** Only allow the right-swipe when this returns true (e.g. pager is at its first slide). */
  canRight?: () => boolean;
  /** Only allow the left-swipe when this returns true. */
  canLeft?: () => boolean;
};

const THRESHOLD = 80;

/**
 * Drag-to-navigate between top-level views on touch devices.
 * The element follows the finger horizontally, then either slides out and navigates or springs back.
 */
export function useSwipeNav<T extends HTMLElement>({ left, right, canLeft, canRight }: Opts) {
  const ref = useRef<T>(null);
  const router = useRouter();
  const opts = useRef({ left, right, canLeft, canRight });
  useEffect(() => {
    opts.current = { left, right, canLeft, canRight };
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (left) router.prefetch(left);
    if (right) router.prefetch(right);

    let x0 = 0, y0 = 0, dx = 0, mode: "idle" | "pending" | "drag" | "scroll" = "idle";
    let allowL = false, allowR = false;

    const set = (x: number, animate: boolean) => {
      el.style.transition = animate ? "transform 220ms cubic-bezier(0.2,0.8,0.2,1), opacity 220ms" : "none";
      el.style.transform = x ? `translateX(${x}px)` : "";
      el.style.opacity = x ? String(Math.max(0.4, 1 - Math.abs(x) / 600)) : "";
    };

    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [data-noswipe]")) return;
      const o = opts.current;
      allowL = !!o.left && (o.canLeft?.() ?? true);
      allowR = !!o.right && (o.canRight?.() ?? true);
      if (!allowL && !allowR) return;
      x0 = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
      dx = 0;
      mode = "pending";
    };

    const move = (e: TouchEvent) => {
      if (mode === "idle" || mode === "scroll") return;
      const mx = e.touches[0].clientX - x0;
      const my = e.touches[0].clientY - y0;
      if (mode === "pending") {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
        const horizontal = Math.abs(mx) > Math.abs(my) * 1.3;
        const ok = (mx < 0 && allowL) || (mx > 0 && allowR);
        mode = horizontal && ok ? "drag" : "scroll";
        if (mode === "scroll") return;
      }
      if (e.cancelable) e.preventDefault();
      // Rubber-band if dragging the "wrong" way.
      dx = (mx < 0 && !allowL) || (mx > 0 && !allowR) ? mx * 0.15 : mx;
      set(dx, false);
    };

    const end = () => {
      if (mode !== "drag") {
        mode = "idle";
        return;
      }
      mode = "idle";
      const o = opts.current;
      const target = dx <= -THRESHOLD && allowL ? o.left : dx >= THRESHOLD && allowR ? o.right : undefined;
      if (!target) return set(0, true);
      set(Math.sign(dx) * window.innerWidth, true);
      sessionStorage.setItem("wt:enter", dx < 0 ? "from-right" : "from-left");
      setTimeout(() => router.push(target), 160);
    };

    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [left, right, router]);

  return ref;
}

/** Class for the incoming page so it slides in from the side the user swiped toward. */
export function useEnterClass() {
  return useSyncExternalStore(
    noop,
    () => {
      const d = sessionStorage.getItem("wt:enter");
      return d === "from-right" ? "enter-from-right" : d === "from-left" ? "enter-from-left" : "";
    },
    () => "",
  );
}

export function clearEnter() {
  sessionStorage.removeItem("wt:enter");
}
