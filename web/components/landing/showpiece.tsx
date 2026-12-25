"use client";

import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Star } from "@/components/ui/star";
import type { Status } from "@/lib/api";
import { drawTiles, type Tiles } from "./tiles";

export interface Step {
  status: Status;
  name: string;
  text: string;
}

interface ShowpieceProps {
  /** The title and the way in */
  children: ReactNode;
  steps: Step[];
  ticket: { number: string; entity: string; subject: string; requester: string; agent: string; ask: string; taken: string; question: string; done: string };
  labels: { journey: string; pause: string; play: string };
}

/** How long each station stays. The last one is the end of the story, and gets time to be seen */
const LENGTHS = [2600, 2600, 3000, 4600];
const LAST = LENGTHS.length - 1;

const still = "(prefers-reduced-motion: reduce)";
function onStillChange(changed: () => void) {
  const query = matchMedia(still);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

/**
 * The first screen: light over a field of tiles, and a ticket on its way. The server sends the last station, which is what
 * people see who have no JavaScript or do not want things to move.
 */
export function Showpiece({ children, steps, ticket, labels }: ShowpieceProps) {
  const isStill = useSyncExternalStore(onStillChange, () => matchMedia(still).matches, () => true);
  const [chosen, setChosen] = useState<boolean>();
  const isPlaying = chosen ?? !isStill;
  const [station, setStation] = useState(LAST);
  const [isSeen, setSeen] = useState(true);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const tiles = useRef<Tiles | null>(null);

  useEffect(() => {
    const field = canvas.current!;
    const drawn = drawTiles(field, () => {
      const at = card.current!.getBoundingClientRect();
      const from = field.getBoundingClientRect();
      return [at.x - from.x + at.width / 2, at.y - from.y + at.height / 2, Math.min(field.clientWidth / 15, 84) + 22];
    });
    tiles.current = drawn;
    if (drawn) field.dataset.drawn = "";
    const watcher = new IntersectionObserver(([entry]) => setSeen(entry!.isIntersecting));
    watcher.observe(field);
    return () => {
      watcher.disconnect();
      drawn?.stop();
      tiles.current = null;
    };
  }, []);

  useEffect(() => tiles.current?.play(isPlaying && isSeen), [isPlaying, isSeen]);
  useEffect(() => {
    if (!isPlaying || !isSeen) return;
    const timer = setTimeout(() => setStation((station + 1) % steps.length), LENGTHS[station]);
    return () => clearTimeout(timer);
  }, [isPlaying, isSeen, station, steps.length]);

  const shown = (from: number) => ({ "data-shown": station >= from });
  return (
    <div
      ref={stage}
      className="stage relative isolate overflow-hidden"
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse") return;
        const { left, top } = event.currentTarget.getBoundingClientRect();
        tiles.current?.point(event.clientX - left, event.clientY - top);
      }}
    >
      <canvas ref={canvas} className="absolute inset-0 -z-1 size-full opacity-0 transition-opacity duration-700 data-drawn:opacity-100" aria-hidden="true" />
      {/* The light stays low where the text is */}
      <div className="absolute inset-0 -z-1 bg-linear-to-r from-stage/80 via-stage/45 to-transparent to-70% rtl:bg-linear-to-l max-lg:bg-none" aria-hidden="true" />
      <div className="mx-auto grid min-h-dvh w-full max-w-[90rem] items-center gap-x-12 gap-y-14 px-4 pt-40 pb-10 sm:px-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:pt-24 xl:px-12">
        <div>{children}</div>
        <div className="mx-auto w-full max-w-108">
          <div ref={card} className="relative drop-shadow-2xl" aria-hidden="true">
            <Star spark placed={station + 1} className="showpiece-star absolute -end-3 -top-14 z-1 size-32 text-brand drop-shadow-lg sm:-end-14 sm:-top-16 sm:size-40" />
            <div className="ticket scheme-light text-ink">
              <div className="p-6 pe-32">
                <p className="text-sm text-muted">
                  {ticket.number} <span className="ms-2">{ticket.entity}</span>
                </p>
                <p className="mt-1 font-display text-xl font-bold text-balance">{ticket.subject}</p>
                <p className="mt-3 grid text-sm font-semibold text-accent">
                  {steps.map(({ status, name }, index) => (
                    <span key={status} data-shown={station === index} className={`shown col-start-1 row-start-1 ${index === LAST ? "text-resolved" : ""}`}>
                      {name}
                    </span>
                  ))}
                </p>
              </div>
              <div className="relative -mt-px grid gap-3 p-6 text-sm before:absolute before:inset-x-5 before:top-0 before:border-t before:border-dashed before:border-control">
                <Line name={ticket.requester}>{ticket.ask}</Line>
                <p {...shown(1)} className="shown text-center text-muted">
                  {ticket.taken}
                </p>
                <Line name={ticket.agent} unit {...shown(2)}>
                  {ticket.question}
                </Line>
                <Line name={ticket.agent} unit done {...shown(3)}>
                  {ticket.done}
                </Line>
              </div>
            </div>
          </div>
          <div className="mt-7 flex items-start gap-4 rounded-lg bg-stage/75 p-4">
            <ol aria-label={labels.journey} className="grid grow grid-cols-4 gap-2 text-sm">
              {steps.map(({ status, name, text }, index) => (
                <li key={status}>
                  <span className="mb-2 block h-1 overflow-hidden rounded-full bg-white/25" aria-hidden="true">
                    <span data-shown={station >= index} className="filled block h-full bg-white" />
                  </span>
                  <span className="block leading-snug font-medium">{name}</span>
                  <span className="sr-only">{text}</span>
                </li>
              ))}
            </ol>
            {/* What moves for longer than five seconds can be stopped */}
            <button
              type="button"
              onClick={() => setChosen(!isPlaying)}
              title={isPlaying ? labels.pause : labels.play}
              className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-md text-ink inset-ring inset-ring-control transition-colors hover:bg-hover noscript:hidden"
            >
              <svg viewBox="0 0 16 16" className="size-4" fill="currentColor" aria-hidden="true">
                <path d={isPlaying ? "M4 3h3v10H4zM9 3h3v10H9z" : "M4.5 2.5 13 8l-8.5 5.5z"} />
              </svg>
              <span className="sr-only">{isPlaying ? labels.pause : labels.play}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Line({ name, unit, done, children, ...props }: { name: string; unit?: boolean; done?: boolean; children: ReactNode; "data-shown"?: boolean }) {
  return (
    <div {...props} className={`shown max-w-[88%] rounded-md px-3.5 py-2.5 ${done ? "ms-auto bg-resolved-soft" : unit ? "ms-auto bg-accent-soft" : "bg-sunken"}`}>
      <p className={`font-semibold ${done ? "text-resolved" : ""}`}>{name}</p>
      <p>{children}</p>
    </div>
  );
}
