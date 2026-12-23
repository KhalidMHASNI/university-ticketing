import type { ReactNode } from "react";
import { Niche, Star } from "./zellige";

/** What stands in place of a page: not found, not allowed, not available. */
export function Message({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="py-8 sm:py-14">
      {/* The star that should be here is missing */}
      <Niche className="mb-7 h-36 w-32">
        <Star className="relative size-16 fill-canvas stroke-control [stroke-dasharray:3_2.4] [stroke-width:1.2]" />
      </Niche>
      <h1 className="text-3xl">{title}</h1>
      <p className="mt-3 mb-7 max-w-[60ch] text-muted">{text}</p>
      {children}
    </div>
  );
}
