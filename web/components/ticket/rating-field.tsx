"use client";

import { useTranslations } from "next-intl";
import { useField } from "@/components/form";
import { Icon } from "@/components/ui/icon";

const scores = ["1", "2", "3", "4", "5"] as const;

/** One to five. Radio buttons under the stars: arrow keys, and no JavaScript needed. */
export function RatingField({ value = "" }: { value?: string }) {
  const t = useTranslations("rating");
  const { attempt, typed = value, attributes, help } = useField("score");
  const { id, name, ...state } = attributes;
  return (
    <fieldset role="radiogroup" aria-required tabIndex={-1} {...state} className="w-fit rounded-md">
      <legend className="mb-1 text-sm font-semibold">{t("score")}</legend>
      {help}
      {/* key: React resets the form after an action, to what was there at first */}
      <div key={`${attempt} ${value}`} className="flex gap-1">
        {scores.map((score) => (
          <label
            key={score}
            title={t(`scores.${score}`)}
            className="grid size-10 cursor-pointer place-items-center rounded-md text-control transition-colors hover:bg-hover hover:text-accent has-checked:text-accent has-focus-visible:outline-2 has-focus-visible:outline-accent has-[~label_:checked]:text-accent has-checked:[&_svg]:fill-current has-[~label_:checked]:[&_svg]:fill-current pointer-coarse:size-11"
          >
            <input type="radio" id={score === "1" ? id : undefined} name={name} value={score} defaultChecked={typed === score} className="sr-only" />
            <Icon name="star" className="size-6.5" />
            <span className="sr-only">{t(`scores.${score}`)}</span>
          </label>
        ))}
      </div>
      <p className="flex justify-between gap-4 text-sm text-muted" aria-hidden="true">
        <span>{t("scores.1")}</span>
        <span>{t("scores.5")}</span>
      </p>
    </fieldset>
  );
}
