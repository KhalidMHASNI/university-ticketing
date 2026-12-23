import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Priority, Status } from "@/lib/api";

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

export const statusTones: Record<Status, Tone> = {
  NEW: "info",
  IN_PROGRESS: "accent",
  WAITING: "warning",
  RESOLVED: "success",
  CLOSED: "neutral",
};

/** How far along its way a ticket is: one, two or three tiles lit, the second one only an outline while it waits. */
export function StatusTrack({ status, className = "h-2 w-6" }: { status: Status; className?: string }) {
  const lit = { NEW: 1, IN_PROGRESS: 2, WAITING: 1, RESOLVED: 3, CLOSED: 3 }[status];
  return (
    <svg viewBox="0 0 24 8" className={`shrink-0 rtl:-scale-x-100 ${className}`} fill="currentColor" aria-hidden="true">
      {[0, 1, 2].map((tile) =>
        status === "WAITING" && tile === 1 ? (
          <path key={tile} d="M12 1.1 14.9 4 12 6.9 9.1 4z" fill="none" stroke="currentColor" strokeWidth="1.6" />
        ) : (
          <path key={tile} d={`M${tile * 8 + 4} 0l4 4-4 4-4-4z`} opacity={tile < lit ? 1 : 0.28} />
        ),
      )}
      {status === "CLOSED" && <path d="M0 3.4h24v1.2H0z" className="fill-closed-soft" />}
    </svg>
  );
}

export function StatusBadge({ status }: { status: Status }) {
  const t = useTranslations("statuses");
  return (
    <Badge tone={statusTones[status]}>
      <StatusTrack status={status} />
      {t(status)}
    </Badge>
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
    <span className={`inline-flex items-center gap-1.5 text-sm ${priorityStyles[priority]}`}>
      <svg viewBox="0 0 14 12" className="h-3 w-3.5 shrink-0 rtl:-scale-x-100" fill="currentColor" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <rect key={step} x={step * 3.6 - 3.6} y={12 - step * 3} width="2.6" height={step * 3} rx="0.8" opacity={step <= level ? 1 : 0.25} />
        ))}
      </svg>
      {t(priority)}
    </span>
  );
}
