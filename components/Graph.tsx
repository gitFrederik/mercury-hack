"use client";
/* eslint-disable react-hooks/refs, react-hooks/purity -- client-only canvas graph: node objects must persist across renders to keep their positions */

import { useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D, { type ForceGraphMethods, type LinkObject, type NodeObject } from "react-force-graph-2d";
import { genreColor } from "@/lib/colors";
import type { Edge } from "@/lib/room";
import type { Profile } from "@/lib/types";

type N = NodeObject<{ id: string; name: string; genre: string; minutes: number; bornAt: number }>;
type L = LinkObject<N, { score: number; similar: boolean }>;

export default function Graph({ profiles, edges, compact = false }: { profiles: Profile[]; edges: Edge[]; compact?: boolean }) {
  const ref = useRef<ForceGraphMethods<N, L> | undefined>(undefined);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const nodes = useRef(new Map<string, N>());
  const font = useRef("sans-serif");
  const maxMin = Math.max(1, ...profiles.map((p) => p.minutes ?? 0));
  const pad = size.w < 700 ? 30 : 90;

  useEffect(() => {
    font.current = getComputedStyle(document.body).fontFamily || "sans-serif";
  }, []);

  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Only rebuild graph data when the set of nodes or edges changes, so the layout doesn't reheat every poll.
  const sig = profiles.map((p) => p.id + p.genre + p.minutes).join() + "|" + edges.map((e) => e.source + e.target + e.score.toFixed(2)).join();
  const graphData = useMemo(() => {
    const keep = new Map<string, N>();
    const firstLoad = nodes.current.size === 0;
    for (const p of profiles) {
      const n = nodes.current.get(p.id) ?? {
        id: p.id,
        name: p.nickname,
        genre: p.genre ?? "",
        minutes: p.minutes ?? 0,
        bornAt: firstLoad ? 0 : Date.now(),
      };
      n.name = p.nickname;
      n.genre = p.genre ?? "";
      n.minutes = p.minutes ?? 0;
      keep.set(p.id, n);
    }
    nodes.current = keep;
    return {
      nodes: [...keep.values()],
      links: edges.map((e) => ({ source: e.source, target: e.target, score: e.score, similar: e.similar })) as L[],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  useEffect(() => {
    const fg = ref.current;
    if (!fg) return;
    // Spread clusters so names stay readable, but cap repulsion so loners don't drift off-screen
    fg.d3Force("charge")?.strength(-260).distanceMax(380);
    fg.d3Force("link")?.distance((l: L) => 55 + 150 * (1 - (l.score ?? 0)));
    fg.d3ReheatSimulation();
    const t = setTimeout(() => fg.zoomToFit(800, pad), 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graphData]);

  // Refit whenever the container size changes (phone rotation, projector resize, first measure)
  useEffect(() => {
    const t = setTimeout(() => ref.current?.zoomToFit(400, pad), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w, size.h]);

  return (
    <div ref={box} className="absolute inset-0">
      <ForceGraph2D<N, L>
        ref={ref}
        width={size.w}
        height={size.h}
        graphData={graphData}
        backgroundColor="rgba(0,0,0,0)"
        cooldownTime={6000}
        linkColor={(l) =>
          l.similar ? `rgba(255,79,163,${0.25 + 0.5 * (l.score ?? 0)})` : `rgba(255,255,255,${0.08 + 0.6 * (l.score ?? 0)})`
        }
        linkLineDash={(l) => (l.similar ? [4, 4] : null)}
        linkWidth={(l) => 0.5 + 6 * (l.score ?? 0)}
        nodeCanvasObject={(node, ctx, scale) => {
          const r = 5 + 9 * Math.sqrt((node.minutes || 0) / maxMin);
          const color = genreColor(node.genre);
          const age = Date.now() - node.bornAt;
          if (node.bornAt && age < 10000) {
            const k = (age % 1500) / 1500;
            ctx.beginPath();
            ctx.arc(node.x!, node.y!, r + 4 + k * 28, 0, 2 * Math.PI);
            ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k)})`;
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(node.x!, node.y!, r, 0, 2 * Math.PI);
          ctx.fillStyle = color;
          ctx.shadowColor = color;
          const big = profiles.length > 35;
          ctx.shadowBlur = big ? 0 : 18;
          ctx.fill();
          ctx.shadowBlur = 0;
          const fresh = node.bornAt && age < 15000;
          if (big && !fresh && r <= 10) return;
          const label = node.name.length > 12 ? node.name.slice(0, 11) + "…" : node.name;
          const fs = (compact ? 13 : fresh ? 28 : size.w < 700 ? 12 : 18) / scale;
          ctx.font = `800 ${fs}px ${font.current}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.lineJoin = "round";
          ctx.lineWidth = 4 / scale;
          ctx.strokeStyle = "rgba(0,0,0,.85)";
          ctx.strokeText(label, node.x!, node.y! + r + 3);
          ctx.fillStyle = "#fff";
          ctx.fillText(label, node.x!, node.y! + r + 3);
        }}
        nodePointerAreaPaint={(node, color, ctx) => {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(node.x!, node.y!, 14, 0, 2 * Math.PI);
          ctx.fill();
        }}
        autoPauseRedraw={false}
        onEngineStop={() => ref.current?.zoomToFit(800, pad)}
        enableZoomInteraction={!compact}
        enablePanInteraction={!compact}
        enableNodeDrag={!compact}
      />
    </div>
  );
}
