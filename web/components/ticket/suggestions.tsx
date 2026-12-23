"use client";

import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import type { Suggestion } from "@/app/[locale]/(app)/tickets/new/suggestions/route";
import { Icon } from "@/components/ui/icon";

const PAUSE_MS = 700;
const SHORTEST = 3;

/** Around the field for the subject: offers help articles that fit it. Only an extra, so a problem shows nothing. */
export function Suggestions({ children }: { children: ReactNode }) {
  const t = useTranslations("suggestions");
  const locale = useLocale();
  const [articles, setArticles] = useState<Suggestion[]>([]);
  const search = useRef<{ timer: ReturnType<typeof setTimeout>; controller: AbortController }>(undefined);

  function stop() {
    clearTimeout(search.current?.timer);
    search.current?.controller.abort();
  }
  useEffect(() => stop, []);

  function look(event: FormEvent) {
    stop();
    const subject = (event.target as HTMLInputElement).value.trim();
    if (subject.length < SHORTEST) return setArticles([]);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/${locale}/tickets/new/suggestions?${new URLSearchParams({ q: subject })}`, controller);
        if (response.ok) setArticles(await response.json());
      } catch {
        // Typing went on, or there is no answer: what is shown stays
      }
    }, PAUSE_MS);
    search.current = { timer, controller };
  }

  return (
    <div>
      <div onInput={look}>{children}</div>
      <div role="status">
        {articles.length > 0 && (
          <div className="mt-3 animate-rise rounded-md border border-line bg-sunken p-4">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Icon name="book" />
              {t("title")}
            </p>
            {/* Read here, so that nothing typed is left behind */}
            <ul className="mt-1">
              {articles.map(({ id, title, text }) => (
                <li key={id}>
                  <details>
                    <summary className="w-fit py-1.5 font-medium text-accent">{title}</summary>
                    <p dir="auto" className="user-text mb-2 max-w-[75ch] text-sm">
                      {text}
                    </p>
                  </details>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
