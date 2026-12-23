import type { ReactNode } from "react";
import { type Glaze, PITCH, rosette, STAR } from "@/lib/zellige";

const glazes: Record<Glaze, string> = {
  blue: "fill-tile-blue",
  green: "fill-tile-green",
  saffron: "fill-tile-saffron",
  clay: "fill-tile-clay",
  lime: "fill-tile-lime",
};

/** One star. The colour is the one of the text, or fill-*. */
export function Star({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={`shrink-0 ${className}`} fill="currentColor" aria-hidden="true">
      <path d={`M24 0${STAR}`} />
    </svg>
  );
}

// Two arcs that meet in a point and come in again below their widest place: a pointed horseshoe
const OPENING = "M40 480V360A250 250 0 0 1 240 13.8A250 250 0 0 1 440 360V480z";
const EDGE = "M40 360A250 250 0 0 1 240 13.8A250 250 0 0 1 440 360";
const MIDDLE = [240, 226] as const;

/** The lit tiles, ring by ring. */
function Rosette({ x, y, rings }: { x: number; y: number; rings?: number }) {
  return (
    <g className="stroke-console" strokeWidth="1.4">
      {rosette(x, y)
        .slice(0, rings)
        .map((ring, index) => (
          <g key={index} className="tile-ring">
            {ring.map(({ glaze, path }, layer) => (
              <path key={layer} d={path} className={glazes[glaze]} />
            ))}
          </g>
        ))}
    </g>
  );
}

/** The head of the home page: the same light, seen from inside. A phone has no room for it. */
export function Threshold({ children }: { children: ReactNode }) {
  return (
    <div className="relative md:console md:mb-6 md:overflow-hidden md:rounded-lg md:ps-7 md:pe-72 md:pt-7 md:shadow-panel">
      <svg viewBox="0 0 288 192" className="absolute inset-y-0 end-0 hidden h-full w-72 [mask-image:linear-gradient(to_right,transparent,#000_60%)] md:block rtl:-scale-x-100" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
        <Rosette x={168} y={96} rings={4} />
      </svg>
      <div className="relative">{children}</div>
    </div>
  );
}

/**
 * A courtyard at night, seen through an arch in the plaster: the landing page, and nowhere else. The light comes in from
 * every side to the star in the middle. What is below, in the same opening, is the content.
 */
export function Courtyard({ children }: { children: ReactNode }) {
  const [x, y] = MIDDLE;
  return (
    <div className="courtyard @container relative">
      <svg viewBox="0 0 480 440" className="block w-full" aria-hidden="true">
        <defs>
          <pattern id="unlit" width={PITCH} height={PITCH} x={x} y={y} patternUnits="userSpaceOnUse">
            <path d={`M24 0${STAR}M-7-7h14v14h-14zM41-7h14v14h-14zM-7 41h14v14h-14zM41 41h14v14h-14z`} className="fill-tile-ground" />
          </pattern>
          <clipPath id="opening">
            <path d={OPENING} />
          </clipPath>
          <linearGradient id="dusk" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0.62" className="[stop-color:var(--color-console)]" stopOpacity="0" />
            <stop offset="0.92" className="[stop-color:var(--color-console)]" />
          </linearGradient>
          <radialGradient id="lamp">
            <stop offset="0" className="[stop-color:var(--color-tile-lime)]" stopOpacity="0.35" />
            <stop offset="0.3" className="[stop-color:var(--color-tile-lime)]" stopOpacity="0" />
            <stop offset="0.3" className="[stop-color:var(--color-console)]" stopOpacity="0" />
            <stop offset="1" className="[stop-color:var(--color-console)]" stopOpacity="0.88" />
          </radialGradient>
        </defs>
        {/* The edge of the arch, cut into the wall and lit from above */}
        <path d={EDGE} className="fill-none stroke-shade" strokeWidth="34" transform="translate(0 4)" />
        <path d={EDGE} className="fill-none stroke-line" strokeWidth="31" />
        <path d={EDGE} className="fill-none stroke-surface" strokeWidth="29" />
        <path d={EDGE} className="fill-none stroke-line" strokeWidth="10" />
        <g clipPath="url(#opening)">
          <path d={OPENING} className="fill-console" />
          <path d={OPENING} fill="url(#unlit)" />
          <Rosette x={x} y={y} />
          <circle cx={x} cy={y} r="300" fill="url(#lamp)" />
          <path d={OPENING} fill="url(#dusk)" />
        </g>
        <path d="M26 366h14v75h-14zM440 366h14v75h-14z" className="fill-surface" />
        <path d="M18 352h26v14h-26zM436 352h26v14h-26z" className="fill-surface stroke-line" />
      </svg>
      {/* The posts of the arch: 14 of 480 wide on both sides of the opening */}
      <div className="mx-[5.4167%] -mt-px bg-surface px-[2.9167%] shadow-[1px_0_var(--color-line),-1px_0_var(--color-line)]">
        <div className="console -mt-1">{children}</div>
      </div>
    </div>
  );
}

/** A small arch cut into the plaster, with the joints of the tiles in it: where nothing is yet. */
export function Niche({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className={`relative grid place-items-center ${className}`} aria-hidden="true">
      <svg viewBox="0 0 96 112" preserveAspectRatio="none" className="absolute inset-0 size-full">
        <defs>
          <pattern id="joints" width="24" height="24" x="0" y="4" patternUnits="userSpaceOnUse">
            <path d={`M24 0${STAR}`} className="fill-none stroke-control" strokeOpacity="0.45" strokeWidth="1.4" transform="scale(0.5)" />
          </pattern>
        </defs>
        <path d={NICHE} className="fill-closed-soft stroke-line" />
        <path d={NICHE} fill="url(#joints)" />
        <path d="M8 76A48 48 0 0 1 48 3A48 48 0 0 1 88 76" className="fill-none stroke-shade" strokeWidth="3" />
      </svg>
      {children}
    </span>
  );
}
const NICHE = "M10 111V80A46 46 0 0 1 48 2A46 46 0 0 1 86 80V111z";
