import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { LanguageSwitcher } from "./language-switcher";

/** The pages outside the signed-in layout: a form set whose three copies are the three languages. */
export function Sheet({ children }: { children: ReactNode }) {
  const t = useTranslations("app");
  return (
    <div className="mx-auto max-w-5xl px-3 pt-8 pb-12 sm:px-8 sm:pt-16">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-5 pe-4 sm:pe-8">
        <p className="text-xl font-bold text-carbon sm:pb-3">{t("name")}</p>
        <LanguageSwitcher className="language-tabs" />
      </header>
      <main className="sheet border border-line bg-white px-5 py-10 sm:px-12 sm:py-14">{children}</main>
    </div>
  );
}
