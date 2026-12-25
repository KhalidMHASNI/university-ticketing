"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useSyncExternalStore } from "react";
import { savePreference } from "@/app/actions";
import { Icon } from "@/components/ui/icon";
import { applyPreference, isPreference, onPreferenceChange, preferences, type Theme } from "@/lib/preferences";

const icons = { system: "screen", light: "sun", dark: "moon" } as const;

/** A form, so that its buttons also work without JavaScript. */
function PreferenceForm({ children }: { children: ReactNode }) {
  return (
    <form
      action={savePreference}
      onSubmit={(event) => {
        const { submitter } = event.nativeEvent as SubmitEvent;
        if (!(submitter instanceof HTMLButtonElement) || !isPreference(submitter.name, submitter.value)) return;
        event.preventDefault();
        applyPreference(submitter.name, submitter.value);
      }}
    >
      {children}
    </form>
  );
}

export function ThemeSwitch({ value }: { value: Theme }) {
  const t = useTranslations("ui.theme");
  const theme = useSyncExternalStore<string | undefined>(onPreferenceChange, () => document.documentElement.dataset.theme, () => value);
  return (
    <PreferenceForm>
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
