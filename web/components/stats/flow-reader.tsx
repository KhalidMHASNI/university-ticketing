"use client";

import { type PointerEvent, type ReactNode, useState } from "react";
import { columnAt, place } from "@/lib/stats";

interface Reading {
  label: string;
  created: string;
  resolved: string;
}

interface FlowReaderProps {
  /** One per column, oldest first */
  rows: Reading[];
  /** Shown while no column is chosen */
  whole: Reading;
  names: { created: string; resolved: string; choose: string };
  rtl: boolean;
  /** The chart, drawn by the server */
  children: ReactNode;
}

/** The legend, which gives the values of the column under the pointer, the finger or the arrow keys. */
export function FlowReader({ rows, whole, names, rtl, children }: FlowReaderProps) {
  const [chosen, setChosen] = useState<number | null>(null);
  const reading = (chosen === null ? undefined : rows[chosen]) ?? whole;
  const last = rows.length - 1;

  function point(event: PointerEvent<HTMLDivElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    setChosen(columnAt((event.clientX - left) / width, rows.length, rtl));
  }

  return (
    <>
      <div className="col-span-full row-start-1 mb-4 flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
        <Name name={names.created} value={reading.created} y={0} className="fill-new" />
        <Name name={names.resolved} value={reading.resolved} y={8} className="fill-resolved" />
        <span className="text-muted">{reading.label}</span>
      </div>
      <div
        className="relative col-start-2 row-start-2 touch-pan-y rounded-xs outline-offset-4 outline-accent has-focus-visible:outline-2"
        onPointerDown={point}
        onPointerMove={point}
        // A finger that is lifted leaves too, and what it chose should stay to be read
        onPointerLeave={(event) => event.pointerType === "mouse" && setChosen(null)}
      >
        {chosen !== null && (
          <svg className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
            <rect x={`${place(chosen, rows.length, rtl) - 50 / rows.length}%`} width={`${100 / rows.length}%`} height="100%" className="fill-hover" />
            <line x1={`${place(chosen, rows.length, rtl)}%`} x2={`${place(chosen, rows.length, rtl)}%`} y1="0" y2="100%" className="stroke-accent" strokeWidth="1.5" />
          </svg>
        )}
        {children}
        {/* The browser's own slider brings the keys, also the other way round in Arabic, and is known to screen readers */}
        <input
          type="range"
          min={0}
          max={last}
          value={chosen ?? last}
          aria-label={names.choose}
          aria-valuetext={`${(rows[chosen ?? last] ?? whole).label}: ${names.created} ${(rows[chosen ?? last] ?? whole).created}, ${names.resolved} ${(rows[chosen ?? last] ?? whole).resolved}`}
          onFocus={() => setChosen((now) => now ?? last)}
          onBlur={() => setChosen(null)}
          onChange={(event) => setChosen(event.target.valueAsNumber)}
          className="pointer-events-none absolute inset-x-0 top-0 h-full w-full opacity-0"
        />
      </div>
    </>
  );
}

/** Its mark sits above or below a line, as in the chart. */
function Name({ name, value, y, className }: { name: string; value: string; y: number; className: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <svg viewBox="0 0 12 14" className="h-3.5 w-3 self-center" aria-hidden="true">
        <rect x="2.5" y={y} width="7" height="6" rx="1" className={className} />
        <rect y="6" width="12" height="2" className="fill-control" />
      </svg>
      {name}
      <span className="min-w-[3ch] font-semibold">{value}</span>
    </span>
  );
}
