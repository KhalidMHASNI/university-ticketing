import type { ReactNode } from "react";

/** What stands in place of a page: not found, not allowed, not available. */
export function Message({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="py-8 sm:py-14">
      {/* A line with a break in it */}
      <svg viewBox="0 0 180 12" className="mb-7 h-3 w-45 rtl:-scale-x-100" fill="none" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
        <path d="M2 6h70M124 6h54" className="stroke-line" />
        <path d="M2 6h70" className="stroke-accent" />
        <circle cx="82" cy="6" r="4.5" className="fill-accent" />
        <circle cx="114" cy="6" r="4" className="stroke-control" strokeWidth="2" />
      </svg>
      <h1 className="text-3xl">{title}</h1>
      <p className="mt-3 mb-7 max-w-[60ch] text-muted">{text}</p>
      {children}
    </div>
  );
}
