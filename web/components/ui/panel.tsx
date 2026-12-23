import type { ReactNode } from "react";

interface PanelProps {
  title?: ReactNode;
  /** The rank of the title in the page, 2 unless the panel is inside a section with its own title */
  level?: 2 | 3;
  description?: ReactNode;
  /** At the end of the title line: a link or small buttons */
  actions?: ReactNode;
  /** For content that brings its own edges, such as a table */
  flush?: boolean;
  className?: string;
  children: ReactNode;
}

/** The one surface that content sits on. Never a panel inside a panel. */
export function Panel({ title, level = 2, description, actions, flush, className = "", children }: PanelProps) {
  const Heading = `h${level}` as const;
  return (
    <section className={`panel min-w-0 ${flush ? "overflow-hidden" : ""} ${className}`}>
      {title && (
        <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 ${flush ? "pb-3 pt-4" : "pt-4"}`}>
          <div className="min-w-0">
            <Heading className="text-lg">{title}</Heading>
            {description && <p className="max-w-[75ch] text-sm text-muted">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {flush ? children : <div className={title ? "px-5 pb-5 pt-3" : "p-5"}>{children}</div>}
    </section>
  );
}
