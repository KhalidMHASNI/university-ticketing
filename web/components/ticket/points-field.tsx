"use client";

import { useLocale, useTranslations } from "next-intl";
import { useField, useOutcome } from "@/components/form";
import type { Point } from "@/lib/api";
import { POINT } from "@/lib/form";
import { inLanguage } from "@/lib/languages";

/** What the service wants to know, to tick what is missing. The API knows a point by its French text. */
export function PointsField({ points }: { points: Point[] }) {
  const t = useTranslations("ask");
  const locale = useLocale();
  const { attempt, attributes, help } = useField("points", t("hint"));
  const { values } = useOutcome();
  return (
    <fieldset tabIndex={-1} aria-invalid={attributes["aria-invalid"]} aria-describedby={attributes["aria-describedby"]} className="rounded-md">
      <legend className="mb-1 text-sm font-semibold">{t("points")}</legend>
      {help}
      <div key={attempt} className="grid gap-0.5">
        {points.map((point, index) => (
          <label key={point.textFr} className="flex w-fit cursor-pointer items-start gap-2.5 rounded-md px-1 py-1.5 [overflow-wrap:anywhere]">
            <input type="checkbox" id={index === 0 ? attributes.id : undefined} name={POINT + point.textFr} defaultChecked={Boolean(values[POINT + point.textFr])} className="mt-1 size-4 shrink-0 accent-accent" />
            {inLanguage(point, "text", locale)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
