"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef } from "react";
import { TextField } from "@/components/form";
import { PriorityBadge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/due";
import type { Priority, Sla, WorkingHours } from "@/lib/api";
import { inWorkingDays } from "@/lib/calendar";
import { formatNumber } from "@/lib/format";
import { useTyped } from "./previews";

const priorities = ["URGENT", "HIGH", "NORMAL", "LOW"] as const;

/** The working hours of each priority, with what they come to in days of a normal week. */
export function SlaFields({ sla, schedule }: { sla: Sla; schedule: WorkingHours[] }) {
  return (
    <div className="mb-5 divide-y divide-line">
      {priorities.map((priority) => (
        <SlaField key={priority} priority={priority} sla={sla} schedule={schedule} />
      ))}
    </div>
  );
}

function SlaField({ priority, sla, schedule }: { priority: Priority; sla: Sla; schedule: WorkingHours[] }) {
  const t = useTranslations("sla");
  const locale = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const hours = Number(useTyped(ref, priority, String(sla[priority])));
  const known = Number.isInteger(hours) && hours > 0;
  const length = inWorkingDays(known ? hours : 0, schedule);
  const parts = (["days", "hours"] as const).map((unit) => ({ unit, count: length[unit] })).filter(({ count }) => count > 0);
  return (
    <div ref={ref} className="grid items-end gap-x-6 gap-y-2 py-4 first:pt-0 sm:grid-cols-[12rem_1fr]">
      <TextField
        name={priority}
        type="number"
        dir="ltr"
        value={String(sla[priority])}
        label={
          <span className="flex items-baseline gap-1.5">
            <PriorityBadge priority={priority} />
            <span className="font-normal text-muted">{t("inHours")}</span>
          </span>
        }
      />
      <div className="grid min-h-9 content-center gap-1.5">
        <span className="font-semibold">
          {new Intl.ListFormat(locale).format(parts.map(({ unit, count }) => t(unit, { count, n: formatNumber(count, locale) })))}
        </span>
        {/* Next to the longest one saved, so that the four can be compared */}
        <Progress value={known ? hours / Math.max(...priorities.map((other) => sla[other])) : 0} />
      </div>
    </div>
  );
}
