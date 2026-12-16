"use client";

import { useEffect, useRef, useState } from "react";

export interface RatingPoint {
  /** ISO date of the match end (or signup for the first point). */
  at: string;
  rating: number;
  /** e.g. "Win vs bob" */
  label: string;
}

// Darker step of the brand lime, validated for the dark surface (lightness band, chroma, 3:1 contrast).
const LINE = "#ff6b2c"; // accent
const SURFACE = "#111114";
const GRID = "#26262c";
const INK_MUTED = "#a1a1aa";
const H = 180;
const PAD = { top: 14, right: 16, bottom: 22, left: 44 };

/** Single-series rating line: crosshair + tooltip on hover/focus, arrow keys to step. */
export function RatingChart({ points }: { points: RatingPoint[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (points.length < 2) return null;

  const ratings = points.map((p) => p.rating);
  const lo = Math.floor((Math.min(...ratings) - 25) / 50) * 50;
  const hi = Math.ceil((Math.max(...ratings) + 25) / 50) * 50;
  const plotW = w - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (r: number) => PAD.top + (1 - (r - lo) / (hi - lo)) * plotH;
  const step = (hi - lo) / 50 > 6 ? Math.ceil((hi - lo) / 4 / 50) * 50 : 50;
  const ticks: number[] = [];
  for (let t = lo; t <= hi; t += step) ticks.push(t);

  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.rating).toFixed(1)}`).join("");

  const nearest = (clientX: number) => {
    const rect = wrap.current!.getBoundingClientRect();
    const px = clientX - rect.left - PAD.left;
    return Math.max(0, Math.min(points.length - 1, Math.round((px / plotW) * (points.length - 1))));
  };

  const h = hover !== null ? points[hover] : null;
  const delta = hover !== null && hover > 0 ? points[hover].rating - points[hover - 1].rating : null;
  // Keep the tooltip beside the point, never over it: flip below when the point is high.
  const tipLeft = hover !== null ? Math.min(Math.max(x(hover) - 80, 0), w - 160) : 0;
  const tipTop = hover !== null && y(points[hover].rating) < H / 2 ? H - 70 : -8;

  return (
    <div ref={wrap} className="relative select-none">
      <svg
        width={w}
        height={H}
        role="img"
        aria-label={`Rating history over ${points.length - 1} matches, from ${Math.round(points[0].rating)} to ${Math.round(points.at(-1)!.rating)}`}
        tabIndex={0}
        className="block outline-none focus-visible:ring-1 focus-visible:ring-line"
        onPointerMove={(e) => setHover(nearest(e.clientX))}
        onPointerLeave={() => setHover(null)}
        onFocus={() => setHover(points.length - 1)}
        onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") setHover((i) => Math.max(0, (i ?? points.length - 1) - 1));
          if (e.key === "ArrowRight") setHover((i) => Math.min(points.length - 1, (i ?? 0) + 1));
        }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
            <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK_MUTED} fontFamily="var(--font-mono-face)">
              {t}
            </text>
          </g>
        ))}
        <text x={PAD.left} y={H - 4} fontSize={11} fill={INK_MUTED}>
          joined
        </text>
        <text x={w - PAD.right} y={H - 4} fontSize={11} fill={INK_MUTED} textAnchor="end">
          latest
        </text>
        <path d={path} fill="none" stroke={LINE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {hover !== null && (
          <>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke={INK_MUTED} strokeOpacity={0.5} strokeWidth={1} />
            <circle cx={x(hover)} cy={y(points[hover].rating)} r={5} fill={LINE} stroke={SURFACE} strokeWidth={2} />
          </>
        )}
      </svg>
      {h && (
        <div
          className="pointer-events-none absolute w-40 rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs shadow-xl"
          style={{ left: tipLeft, top: tipTop }}
        >
          <p className="font-mono text-base font-semibold text-ink">
            {Math.round(h.rating)}
            {delta !== null && (
              <span className={`ml-1.5 text-xs font-normal ${delta >= 0 ? "text-good" : "text-bad"}`}>
                {delta >= 0 ? "+" : ""}
                {Math.round(delta)}
              </span>
            )}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-muted">
            <span className="inline-block h-0.5 w-3 rounded" style={{ background: LINE }} />
            <span className="truncate">{h.label}</span>
          </p>
          <p className="text-faint">{new Date(h.at).toLocaleDateString()}</p>
        </div>
      )}
    </div>
  );
}
