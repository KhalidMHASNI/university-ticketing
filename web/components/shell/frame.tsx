import type { ReactNode } from "react";
import { LanguageSwitcher } from "@/components/language-switcher";
import type { Theme } from "@/lib/preferences";
import { Brand } from "./brand";
import { ThemeSwitch } from "./preferences";

/** The pages outside the signed-in layout. */
export function Frame({ theme, children }: { theme?: Theme; children: ReactNode }) {
  return (
    <div className="isolate flex min-h-dvh overflow-x-clip flex-col bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-[82rem] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2.5 sm:px-6 xl:px-12">
          <Brand />
          <LanguageSwitcher />
        </div>
      </header>
      <main className="mx-auto w-full max-w-[82rem] grow px-4 pb-10 sm:px-6 xl:px-12">{children}</main>
      {theme && (
        <footer className="mx-auto w-full max-w-[82rem] px-4 pb-8 sm:px-6 xl:px-12">
          <ThemeSwitch value={theme} />
        </footer>
      )}
    </div>
  );
}
