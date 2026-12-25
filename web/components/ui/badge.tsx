import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Priority, Status } from "@/lib/api";
import { Star } from "./star";

const tones = {
  neutral: "bg-closed-soft text-closed",
  accent: "bg-progress-soft text-progress",
  info: "bg-new-soft text-new",
  success: "bg-resolved-soft text-resolved",
  warning: "bg-waiting-soft text-waiting",
  danger: "bg-danger-soft text-danger",
  /** Only for what requesters never see */
  internal: "bg-note-soft text-note",
} as const;

export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 rounded-sm px-2 py-0.5 text-sm font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

const statusColors: Record<Status, string> = {
  NEW: "text-new",
  IN_PROGRESS: "text-progress",
  WAITING: "text-waiting",
  RESOLVED: "text-resolved",
  CLOSED: "text-closed",
};

export const placed: Record<Status, number> = { NEW: 1, IN_PROGRESS: 2, WAITING: 3, RESOLVED: 4, CLOSED: 4 };

/** How far the star of the ticket is. Told apart by its tiles, not only by its colour. Say the status beside it. */
export function StatusIcon({ status, className = "size-5" }: { status: Status; className?: string }) {
  return <Star placed={placed[status]} className={`${statusColors[status]} ${className}`} />;
}

export function StatusBadge({ status }: { status: Status }) {
  const t = useTranslations("statuses");
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 align-middle text-sm font-medium">
      <StatusIcon status={status} />
      {t(status)}
    </span>
  );
}

const priorityStyles: Record<Priority, string> = {
  LOW: "text-muted",
  NORMAL: "text-ink",
  HIGH: "font-semibold text-high",
  URGENT: "font-semibold text-danger",
};

/** Four steps, as many filled as the priority is high. */
export function PriorityBadge({ priority }: { priority: Priority }) {
  const t = useTranslations("priorities");
  const level = { LOW: 1, NORMAL: 2, HIGH: 3, URGENT: 4 }[priority];
  return (
    <span className={`inline-flex items-center gap-1.5 align-middle text-sm ${priorityStyles[priority]}`}>
      <svg viewBox="0 0 14 12" className="h-3 w-3.5 shrink-0 rtl:-scale-x-100" fill="currentColor" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <rect key={step} x={step * 3.6 - 3.6} y={12 - step * 3} width="2.6" height={step * 3} rx="0.8" opacity={step <= level ? 1 : 0.25} />
        ))}
      </svg>
      {t(priority)}
    </span>
  );
}
