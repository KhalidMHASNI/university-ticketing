import type { ReactNode } from "react";
import { Icon, type IconName } from "./icon";

const looks = {
  info: { icon: "info", className: "bg-new-soft text-new" },
  success: { icon: "check", className: "bg-resolved-soft text-resolved" },
  warning: { icon: "alert", className: "bg-waiting-soft text-waiting" },
  danger: { icon: "outage", className: "bg-danger-soft text-danger" },
} satisfies Record<string, { icon: IconName; className: string }>;

export type NoticeTone = keyof typeof looks;

interface NoticeProps {
  tone?: NoticeTone;
  title?: ReactNode;
  /** "alert" is read at once, "status" at the next pause. Leave it out for what is there from the start. */
  role?: "alert" | "status";
  className?: string;
  children?: ReactNode;
}

/** A message in the page, next to what it is about. */
export function Notice({ tone = "info", title, role, className = "", children }: NoticeProps) {
  const look = looks[tone];
  return (
    <div role={role} className={`flex items-start gap-3 rounded-md px-4 py-3 ${look.className} ${className}`}>
      <Icon name={look.icon} className="mt-0.75 size-4.5" />
      <div className="min-w-0 grow">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={`max-w-[80ch] ${title ? "text-sm" : ""}`}>{children}</div>}
      </div>
    </div>
  );
}
