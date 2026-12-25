import type { ReactNode } from "react";
import { Icon, type IconName } from "./icon";
import { Star } from "./star";

interface EmptyStateProps {
  icon?: IconName;
  title: string;
  text?: string;
  /** What to do about it */
  children?: ReactNode;
}

export function EmptyState({ icon = "ticket", title, text, children }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="relative grid size-20 place-items-center text-accent">
        <Star placed={0} className="absolute inset-0 size-full" />
        <Icon name={icon} className="relative size-7" />
      </span>
      <p className="mt-3 font-display text-lg font-bold text-balance">{title}</p>
      {text && <p className="mt-1 max-w-[50ch] text-sm text-muted">{text}</p>}
      {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}
