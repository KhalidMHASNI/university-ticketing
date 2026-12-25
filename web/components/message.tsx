import type { ReactNode } from "react";
import { Star } from "./ui/star";

/** What stands in place of a page: not found, not allowed, not available. */
export function Message({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="py-10 sm:py-20">
      {/* The tile that has not arrived */}
      <Star placed={3} className="mb-6 size-20 text-accent sm:size-28" />
      <h1 className="max-w-[24ch] text-3xl sm:text-4xl">{title}</h1>
      <p className="mt-3 mb-7 max-w-[60ch] text-lg text-muted">{text}</p>
      {children}
    </div>
  );
}
