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

const columns = { 3: "@3xl:grid-cols-3", 4: "@3xl:grid-cols-4", 5: "@3xl:grid-cols-3 @5xl:grid-cols-5" };

/** Three to five figures in one panel, each with its meaning in words. */
export function Figures({ label, items }: { label: string; items: FigureProps[] }) {
  return (
    <section aria-label={label} className="panel @container overflow-hidden">
      <ul className={`grid grid-cols-2 gap-px bg-line ${columns[items.length as keyof typeof columns]}`}>
        {items.map((item) => (
          <Figure key={item.label} {...item} />
        ))}
      </ul>
    </section>
  );
}

function Figure({ label, value, text, href, lamp }: FigureProps) {
  return (
    <li
      className={`relative bg-surface px-4 pt-4 pb-4 transition-colors @3xl:px-5 @max-3xl:last:odd:col-span-full ${href ? "hover:bg-hover" : ""}`}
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
