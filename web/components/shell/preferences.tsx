"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { savePreference } from "@/app/actions";
import { Icon } from "@/components/ui/icon";
import { applyPreference, isPreference, preferences, type Theme } from "@/lib/preferences";

const icons = { system: "screen", light: "sun", dark: "moon" } as const;

/** A form, so that its buttons also work without JavaScript. `onChange` gets the value of the button used. */
function PreferenceForm({ className, onChange, children }: { className?: string; onChange?: (value: string) => void; children: ReactNode }) {
  return (
    <form
      action={savePreference}
      className={className}
      onSubmit={(event) => {
        const { submitter } = event.nativeEvent as SubmitEvent;
        if (!(submitter instanceof HTMLButtonElement) || !isPreference(submitter.name, submitter.value)) return;
        event.preventDefault();
        applyPreference(submitter.name, submitter.value);
        onChange?.(submitter.value);
      }}
    >
      {children}
    </form>
  );
}

export function ThemeSwitch({ value }: { value: Theme }) {
  const t = useTranslations("ui.theme");
  const [theme, setTheme] = useState<string>(value);
  return (
    <PreferenceForm onChange={setTheme}>
      <div role="group" aria-label={t("label")} className="segmented">
        {preferences.theme.map((option) => (
          <button key={option} name="theme" value={option} aria-pressed={option === theme}>
            <Icon name={icons[option]} className="size-4" />
            {t(option)}
          </button>
        ))}
      </div>
    </PreferenceForm>
  );
}

/** Two buttons of which CSS shows one: what they do is in the page's attribute, not in a state that could disagree. */
export function SidebarToggle() {
  const t = useTranslations("ui");
  return (
    <PreferenceForm>
      <button name="sidebar" value="collapsed" className="menu-item text-muted collapsed:hidden">
        <Icon name="sidebar" />
        {t("collapse")}
      </button>
      <button name="sidebar" value="open" title={t("expand")} className="menu-item hidden text-muted collapsed:flex">
        <Icon name="sidebar" />
        <span className="sr-only">{t("expand")}</span>
      </button>
    </PreferenceForm>
  );
}
