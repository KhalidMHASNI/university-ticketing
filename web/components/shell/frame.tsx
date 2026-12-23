import type { ReactNode } from "react";
import { LanguageSwitcher } from "@/components/language-switcher";
import type { Theme } from "@/lib/preferences";
import { Brand } from "./brand";
import { ThemeSwitch } from "./preferences";

/** The pages outside the signed-in layout. */
export function Frame({ theme, aside, children }: { theme?: Theme; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <div className="flex min-w-0 grow flex-col px-5 sm:px-10 xl:px-16">
        <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-5">
          <Brand className="text-lg" />
          <LanguageSwitcher />
        </header>
        <main className="flex w-full max-w-2xl grow flex-col justify-center py-10 2xl:max-w-4xl">{children}</main>
        {theme && (
          <footer className="py-5">
            <ThemeSwitch value={theme} />
          </footer>
        )}
      </div>
      {aside}
    </div>
  );
}
