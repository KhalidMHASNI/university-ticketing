import type { ReactNode } from "react";
import { Niche, Star } from "@/components/zellige";
import { Icon, type IconName } from "./icon";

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
      <Niche className="h-28 w-24">
        <Star className="absolute size-14 text-surface" />
        <Icon name={icon} className="relative size-6 text-accent" />
      </Niche>
      <p className="mt-4 font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-[50ch] text-sm text-muted">{text}</p>}
      {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}
