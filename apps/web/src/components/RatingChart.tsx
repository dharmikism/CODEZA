"use client";

import { useEffect, useId, useRef, useState, type PointerEvent } from "react";

export interface RatingPoint {
  /** ISO date of the match end (or signup for the first point). */
  at: string;
  rating: number;
  /** e.g. "Win vs bob" */
  label: string;
}

const HEIGHT = 202;
const TOP = 12;
const BOTTOM = HEIGHT - 30;
const LEFT = 43;
const ACCENT = "var(--color-accent)";
const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

function changeText(change: number) {
  return change > 0 ? `+${change}` : change < 0 ? `−${-change}` : "0";
}

function Change({ value }: { value: number }) {
  const color = value > 0 ? "text-good" : value < 0 ? "text-bad" : "text-muted";
  return <span className={`font-mono font-semibold ${color}`}>{changeText(value)}</span>;
}

function scale(points: RatingPoint[]) {
  const ratings = points.map((p) => p.rating);
  const min = Math.min(...ratings);
  const max = Math.max(...ratings);
  const step = [25, 50, 100, 200, 250, 500, 1000].find((s) => max - min <= 4 * s)
    ?? Math.ceil((max - min) / 4000) * 1000;
  let low = Math.floor(min / step) * step;
  let high = Math.ceil(max / step) * step;
  // Leave room for a flat line, including a player with a single rating.
  if (high - low < 2 * step) {
    low -= step;
    high += step;
  }
  return {
    ticks: Array.from({ length: (high - low) / step + 1 }, (_, i) => low + step * i),
    y: (rating: number) => BOTTOM - (rating - low) / (high - low) * (BOTTOM - TOP),
  };
}

/** Points are chronological, starting with the rating before the oldest supplied match. */
export function RatingChart({ points }: { points: RatingPoint[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  const fill = useId();
  const [width, setWidth] = useState(540);
  const [range, setRange] = useState(100);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(160, Math.floor(entry.contentRect.width))));
    observer.observe(wrap.current!);
    return () => observer.disconnect();
  }, []);

  const available = Math.min(100, Math.max(0, points.length - 1));
  const options = [10, 25].filter((n) => n < available).concat(available);
  const count = Math.min(range, available);
  // Retain the preceding rating so the first match in a shorter range counts towards the change.
  const series = points.slice(-count - 1);
  const change = count ? Math.round(series[count].rating - series[0].rating) : 0;
  const { ticks, y } = series.length ? scale(series) : { ticks: [], y: () => 0 };
  const right = width - 10;
  const plotWidth = right - LEFT;
  const x = (i: number) => LEFT + plotWidth * i / (count || 1);
  const path = series.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.rating).toFixed(1)}`).join(" ");
  const intervals = Math.min(count, Math.max(1, Math.min(5, Math.floor(plotWidth / 72))));
  const index = Math.min(count, active ?? count);
  const point = series[index];
  const delta = index ? Math.round(point.rating - series[index - 1].rating) : null;
  const pointDate = point ? date.format(new Date(point.at)) : "";
  const dateLabel = index ? `${pointDate} · ${time.format(new Date(point.at))} UTC` : pointDate;
  const pointLabel = index === 0 && count < available ? `Before these ${count} matches` : point?.label;
  const tooltipWidth = Math.min(width, 208);

  function inspect(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const sx = (event.clientX - rect.left) * width / rect.width;
    setActive(Math.max(0, Math.min(count, Math.round((sx - LEFT) / plotWidth * count))));
  }

  return (
    <div ref={wrap} className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <div>
          <h2 className="font-display text-xl font-bold">Rating history</h2>
          <p className="mt-1 text-xs text-muted" aria-live="polite">
            {count ? (
              <><Change value={change} /> over {count} {count === 1 ? "match" : "matches"}</>
            ) : "No rated matches yet"}
          </p>
        </div>
        {options.length > 1 && (
          <div role="group" aria-label="Matches shown" className="flex gap-0.5 font-mono text-xs">
            {options.map((n) => (
              <button
                key={n}
                type="button"
                aria-label={`Last ${n} matches`}
                title={`Last ${n} matches`}
                aria-pressed={count === n}
                onClick={() => { setRange(n === available ? 100 : n); setActive(null); }}
                className="min-h-8 min-w-8 rounded px-1 text-muted hover:bg-white/5 hover:text-ink aria-pressed:bg-white/10 aria-pressed:text-ink"
              >
                {n}
              </button>
            ))}
          </div>
        )}
      </div>
      {point && (
        <div
          role={count ? "slider" : "img"}
          aria-label={count ? "Rating history" : `Starting rating ${Math.round(point.rating)}`}
          aria-valuemin={count ? 0 : undefined}
          aria-valuemax={count || undefined}
          aria-valuenow={count ? index : undefined}
          aria-valuetext={count ? `${pointLabel}, ${dateLabel}, rating ${Math.round(point.rating)}${delta === null ? "" : `, change ${changeText(delta)}`}` : undefined}
          tabIndex={count ? 0 : undefined}
          className={`relative mt-3 select-none focus-visible:outline-1 focus-visible:outline-accent ${count ? "touch-pan-y cursor-crosshair" : ""}`}
          onPointerDown={count ? (e) => { e.currentTarget.focus({ preventScroll: true }); inspect(e); } : undefined}
          onPointerMove={count ? inspect : undefined}
          onPointerLeave={(e) => { if (e.pointerType !== "touch") setActive(null); }}
          onPointerCancel={() => setActive(null)}
          onFocus={() => setActive(count)}
          onBlur={() => setActive(null)}
          onKeyDown={(e) => {
            switch (e.key) {
              case "Home": setActive(0); break;
              case "End": setActive(count); break;
              case "ArrowLeft": case "ArrowDown": setActive(Math.max(0, index - 1)); break;
              case "ArrowRight": case "ArrowUp": setActive(Math.min(count, index + 1)); break;
              case "Escape": setActive(null); break;
              default: return;
            }
            e.preventDefault();
          }}
        >
          <svg width="100%" height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true" className="block font-mono text-[11px]">
            <defs>
              <linearGradient id={fill} x2="0" y2="1">
                <stop stopColor={ACCENT} stopOpacity=".14" />
                <stop offset="1" stopColor={ACCENT} stopOpacity="0" />
              </linearGradient>
            </defs>
            {ticks.map((r) => (
              <g key={r}>
                <line x1={LEFT} x2={right} y1={y(r)} y2={y(r)} stroke="currentColor" strokeOpacity=".15" strokeDasharray="3 5" />
                <text x={LEFT - 10} y={y(r)} dy=".33em" textAnchor="end" className="fill-muted">{r}</text>
              </g>
            ))}
            {count ? (
              <>
                {Array.from({ length: intervals + 1 }, (_, i) => {
                  const n = Math.round(i / intervals * count);
                  return (
                    <text key={n} x={x(n)} y={HEIGHT - 4} className="fill-muted" textAnchor={n === 0 ? "start" : n === count ? "end" : "middle"}>
                      {n === 0 ? "Start" : `#${n}`}
                    </text>
                  );
                })}
                <path d={`${path} V${BOTTOM} H${LEFT} Z`} fill={`url(#${fill})`} />
                <path d={path} fill="none" stroke={ACCENT} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
                {count <= 16 && series.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.rating)} r="2.8" fill={ACCENT} />)}
                {active !== null && <line x1={x(index)} x2={x(index)} y1={TOP} y2={BOTTOM} stroke="currentColor" strokeOpacity=".45" />}
              </>
            ) : (
              <>
                <text x={LEFT + 14} y={y(point.rating) - 13} className="fill-ink font-sans text-sm font-medium">Starting rating</text>
                <text x={LEFT} y={HEIGHT - 4} className="fill-muted">{pointDate}</text>
              </>
            )}
            <circle cx={x(index)} cy={y(point.rating)} r="9" fill={ACCENT} fillOpacity=".21" />
            <circle cx={x(index)} cy={y(point.rating)} r="4.5" fill={ACCENT} stroke="var(--color-surface)" strokeWidth="1.5" />
          </svg>
          {count > 0 && active !== null && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute rounded-md border border-white/15 bg-bg px-3 py-2 text-xs shadow-lg"
              style={{
                width: tooltipWidth,
                left: Math.max(0, Math.min(width - tooltipWidth, x(index) - tooltipWidth / 2)),
                ...(y(point.rating) < HEIGHT / 2 ? { bottom: 0 } : { top: 0 }),
              }}
            >
              <p className="flex items-baseline gap-2">
                <strong className="font-mono text-base">{Math.round(point.rating)}</strong>
                {delta !== null && <Change value={delta} />}
              </p>
              <p className="break-all">{pointLabel}</p>
              <p className="mt-0.5 text-muted">{dateLabel}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
