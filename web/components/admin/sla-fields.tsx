"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef } from "react";
import { TextField } from "@/components/form";
import { PriorityBadge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/due";
import type { Priority, Sla } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { useTyped } from "./previews";

/** The hours of each priority, with what they come to in days. */
export function SlaFields({ sla }: { sla: Sla }) {
  return (
    <div className="mb-5 divide-y divide-line">
      {(["URGENT", "HIGH", "NORMAL", "LOW"] as const).map((priority) => (
        <SlaField key={priority} priority={priority} sla={sla} />
      ))}
    </div>
  );
}

function SlaField({ priority, sla }: { priority: Priority; sla: Sla }) {
  const t = useTranslations("sla");
  const locale = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const hours = Number(useTyped(ref, priority, String(sla[priority])));
  const known = Number.isInteger(hours) && hours > 0;
  const parts = [
    { unit: "days" as const, count: Math.floor(hours / 24) },
    { unit: "hours" as const, count: hours % 24 },
  ].filter(({ count }) => count > 0);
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
          {known
            ? new Intl.ListFormat(locale).format(parts.map(({ unit, count }) => t(unit, { count, n: formatNumber(count, locale) })))
            : ""}
        </span>
        {/* Next to the longest one saved, so that the four can be compared */}
        <Progress value={known ? hours / Math.max(...Object.values(sla)) : 0} />
      </div>
    </div>
  );
}
