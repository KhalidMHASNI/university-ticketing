import { useTranslations } from "next-intl";
import type { Priority, Status } from "@/lib/api";

const statusStyles: Record<Status, string> = {
  NEW: "border-carbon bg-carbon text-white",
  IN_PROGRESS: "border-carbon bg-white text-carbon",
  WAITING: "border-ink bg-copy-yellow",
  RESOLVED: "border-resolved bg-white text-resolved",
  CLOSED: "border-line bg-desk text-muted",
};

export function StatusLabel({ status }: { status: Status }) {
  const t = useTranslations("statuses");
  return (
    <span className={`inline-block rounded-sm border px-2 text-sm font-semibold ${statusStyles[status]}`}>
      {t(status)}
    </span>
  );
}

const priorityStyles: Record<Priority, string> = {
  LOW: "text-muted",
  NORMAL: "",
  HIGH: "font-bold",
  URGENT: "font-bold text-danger",
};

export function PriorityLabel({ priority }: { priority: Priority }) {
  const t = useTranslations("priorities");
  return <span className={priorityStyles[priority]}>{t(priority)}</span>;
}
