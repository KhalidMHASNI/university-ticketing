"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, type RefObject, useRef, useSyncExternalStore } from "react";
import { ArticleBody } from "@/components/article-body";
import { ServiceIcon } from "@/components/service-icon";
import { tones } from "@/components/shell/announcements";
import { Notice } from "@/components/ui/notice";
import type { Locale } from "@/i18n/routing";
import type { Announcement, Service } from "@/lib/api";
import { suffixes } from "@/lib/languages";
import { fromMoroccanClock } from "@/lib/moroccan-time";
import { Period } from "./period";

function subscribe(notify: () => void) {
  document.addEventListener("input", notify);
  return () => document.removeEventListener("input", notify);
}

/** What a field of the form around `inside` holds, while somebody types. Before JavaScript, what was saved. */
export function useTyped(inside: RefObject<HTMLElement | null>, name: string, saved = ""): string {
  const read = () => {
    const field = inside.current?.closest("form")?.elements.namedItem(name);
    return field && "value" in field ? String(field.value) : saved;
  };
  return useSyncExternalStore(subscribe, read, () => saved);
}

function Preview({ ref, locale, empty, children }: { ref: RefObject<HTMLDivElement | null>; locale: Locale; empty: boolean; children: ReactNode }) {
  const t = useTranslations("admin");
  return (
    <div ref={ref} className="min-w-0">
      <p className="mb-1 text-sm font-semibold text-muted">{t("preview")}</p>
      <div className="rounded-md bg-sunken p-4">
        {empty ? (
          <p className="text-sm text-muted">{t("previewEmpty")}</p>
        ) : (
          <div lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
            {children}
          </div>
        )}
      </div>
    </div>
  );
}

export function ArticlePreview({ locale, title, body }: { locale: Locale; title?: string; body?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const typedTitle = useTyped(ref, `title${suffixes[locale]}`, title);
  const typedBody = useTyped(ref, `body${suffixes[locale]}`, body);
  return (
    <Preview ref={ref} locale={locale} empty={!typedTitle.trim() && !typedBody.trim()}>
      <p className="user-text mb-4 text-xl font-semibold">{typedTitle}</p>
      <ArticleBody text={typedBody} level={3} />
    </Preview>
  );
}

/** As in the catalogue, then above the ticket. `toTell` is in the language of the text and not in that of the page. */
export function ServicePreview({ locale, service, toTell }: { locale: Locale; service?: Service; toTell: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const suffix = suffixes[locale];
  const icon = useTyped(ref, "icon", service?.icon ?? "OTHER") as Service["icon"];
  const name = useTyped(ref, `name${suffix}`, service?.[`name${suffix}`]);
  const description = useTyped(ref, `description${suffix}`, service?.[`description${suffix}`]);
  const points = useTyped(ref, `hint${suffix}`, service?.[`hint${suffix}`]).split("\n").filter((point) => point.trim());
  return (
    <Preview ref={ref} locale={locale} empty={!name.trim() && !description.trim() && points.length === 0}>
      <div className="flex items-start gap-3">
        <ServiceIcon icon={icon} />
        <div className="min-w-0">
          <p className="user-text font-semibold">{name}</p>
          <p className="user-text text-sm text-muted">{description}</p>
        </div>
      </div>
      {points.length > 0 && (
        <>
          <p className="mt-4 mb-1 text-sm font-semibold">{toTell}</p>
          <ul className="grid list-disc gap-1 ps-6 marker:text-muted">
            {points.map((point, index) => (
              <li key={index} className="ps-1 [overflow-wrap:anywhere]">
                {point}
              </li>
            ))}
          </ul>
        </>
      )}
    </Preview>
  );
}

interface AnnouncementPreviewProps {
  locale: Locale;
  level?: Announcement["level"];
  text?: string;
  /** What stands in front of the text, in the language of the text and not in that of the page */
  words: Record<Announcement["level"], string>;
}

export function AnnouncementPreview({ locale, level = "INFO", text, words }: AnnouncementPreviewProps) {
  const ref = useRef<HTMLDivElement>(null);
  const typedLevel = useTyped(ref, "level", level) as Announcement["level"];
  const typedText = useTyped(ref, `text${suffixes[locale]}`, text);
  return (
    <Preview ref={ref} locale={locale} empty={!typedText.trim()}>
      <Notice tone={tones[typedLevel]}>
        <span className="user-text">
          <strong className="font-semibold">{words[typedLevel]}</strong> {typedText}
        </span>
      </Notice>
    </Preview>
  );
}

/** The two dates in words, so that a missing end does not go unnoticed. */
export function PeriodPreview({ startsAt, endsAt }: { startsAt: string; endsAt?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const start = fromMoroccanClock(useTyped(ref, "startsAt", startsAt));
  const end = fromMoroccanClock(useTyped(ref, "endsAt", endsAt));
  return (
    <p ref={ref} role="status" className="mt-3 text-sm text-muted">
      {start && <Period startsAt={start} endsAt={end} />}
    </p>
  );
}
