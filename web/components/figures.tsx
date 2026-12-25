import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { LinkPending } from "./ui/link-pending";

interface FigureProps {
  label: string;
  value: ReactNode;
  /** What the figure means, or why there is none */
  text: string;
  /** The tickets behind it: the whole field becomes the link */
  href?: string;
  /** Red when it asks for something, pale when there is nothing */
  tone?: "danger" | "off";
}

// A little less than the share of a column: they grow, so that the last row is always full
const widths = { 3: "@3xl:basis-[30%]", 4: "@3xl:basis-[22%]", 5: "@3xl:basis-[30%] @5xl:basis-[18%]" };

/** Three to five figures in one panel, each with its meaning in words. */
export function Figures({ label, items }: { label: string; items: FigureProps[] }) {
  return (
    <div className="panel @container overflow-hidden">
      <ul aria-label={label} className="flex flex-wrap gap-px bg-line">
        {items.map((item) => (
          <Figure key={item.label} {...item} width={widths[items.length as keyof typeof widths]} />
        ))}
      </ul>
    </div>
  );
}

function Figure({ label, value, text, href, tone, width }: FigureProps & { width: string }) {
  return (
    <li
      className={`relative min-w-0 grow basis-[45%] bg-surface p-4 transition-colors @3xl:px-5 ${width} ${href ? "hover:bg-hover" : ""}`}
    >
      <p className="text-sm font-medium">
        {href ? (
          <Link href={href} className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent">
            {label}
            <LinkPending />
          </Link>
        ) : (
          label
        )}
      </p>
      <p className={`mt-1.5 font-display text-3xl font-bold wrap-break-word ${tone === "off" ? "text-muted" : tone === "danger" ? "text-danger" : ""}`}>
        {value}
      </p>
      <p className="mt-1 text-sm text-muted">{text}</p>
    </li>
  );
}
