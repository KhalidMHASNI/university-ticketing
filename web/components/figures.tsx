import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { LinkPending } from "./ui/link-pending";

const lamps = { off: "bg-line", accent: "bg-accent", warning: "bg-waiting", danger: "bg-danger" };

interface FigureProps {
  label: string;
  value: ReactNode;
  /** What the figure means, or why there is none */
  text: string;
  /** The tickets behind it: the whole field becomes the link */
  href?: string;
  /** The line above the figure, lit when it asks for something */
  lamp?: keyof typeof lamps;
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

function Figure({ label, value, text, href, lamp, width }: FigureProps & { width: string }) {
  return (
    <li
      className={`relative min-w-0 grow basis-[45%] bg-surface p-4 transition-colors @3xl:px-5 ${width} ${href ? "hover:bg-hover" : ""}`}
    >
      {lamp && <span className={`absolute inset-x-0 top-0 h-0.75 ${lamps[lamp]}`} />}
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
      <p className={`mt-1 text-3xl font-semibold [font-variant-numeric:proportional-nums] ${lamp === "off" ? "text-muted" : lamp === "danger" ? "text-danger" : ""}`}>
        {value}
      </p>
      <p className="mt-1 text-sm text-muted">{text}</p>
    </li>
  );
}
