"use client";

import type { ReactNode } from "react";
import { useOutcome } from "@/components/form";

/** Tickets to tick, all ticked at first. After a problem they are as they were: nothing moves that was left out. */
export function TicketPicks({ label, tickets }: { label: string; tickets: { number: number; content: ReactNode }[] }) {
  const { attempt, done, values } = useOutcome();
  return (
    <fieldset>
      <legend className="sr-only">{label}</legend>
      <ul className="border-y border-line">
        {tickets.map(({ number, content }) => {
          const name = `ticket-${number}`;
          return (
            <li key={number} className="border-b border-line last:border-0">
              <label className="flex cursor-pointer items-start gap-3 px-5 py-3 hover:bg-hover">
                {/* key: React resets the form after an action */}
                <input key={attempt} type="checkbox" name={name} defaultChecked={attempt === 0 || done || Boolean(values[name])} className="mt-1 size-4 shrink-0" />
                <span className="min-w-0 grow">{content}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
