"use client";

import { useTranslations } from "next-intl";
import { useField } from "@/components/form";
import { serviceIcons } from "@/components/service-icon";
import { Icon } from "@/components/ui/icon";
import type { Service } from "@/lib/api";
import { serviceIconValues } from "@/lib/api-schema";

/** One drawing of the fixed list. Radio buttons under the drawings: arrow keys, and no JavaScript needed. */
export function ServiceIconField({ value }: { value: Service["icon"] }) {
  const t = useTranslations("services");
  const { attempt, typed = value, attributes, help } = useField("icon");
  const { id, name, ...state } = attributes;
  return (
    <fieldset role="radiogroup" aria-required tabIndex={-1} {...state} className="rounded-md">
      <legend className="mb-1 text-sm font-semibold">{t("icon")}</legend>
      {help}
      {/* key: React resets the form after an action, to what was there at first */}
      <div key={`${attempt} ${value}`} className="segmented">
        {serviceIconValues.map((icon, index) => (
          <label key={icon} className="min-h-11">
            <input type="radio" id={index === 0 ? id : undefined} name={name} value={icon} defaultChecked={typed === icon} className="sr-only" />
            <Icon name={serviceIcons[icon]} className="size-5" />
            {t(`icons.${icon}`)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
