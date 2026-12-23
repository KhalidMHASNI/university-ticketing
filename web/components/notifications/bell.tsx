"use client";

import { useLocale, useTranslations } from "next-intl";
import { Suspense, use, useEffect, useId, useRef, useState } from "react";
import { markRead } from "@/app/[locale]/(app)/notifications/actions";
import { IconButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import type { Notification } from "@/lib/api";
import type { FormState } from "@/lib/form";
import { formatNumber } from "@/lib/format";
import { poll } from "@/lib/polling";
import { NotificationList } from "./notification-list";

async function ask<T>(path: string): Promise<T> {
  const response = await fetch(path, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(String(response.status), { cause: response.status });
  return response.json();
}

/** A link to all notifications. With JavaScript it opens the latest ones instead. */
export function Bell({ count }: { count: Promise<number> }) {
  const t = useTranslations("notifications");
  const locale = useLocale();
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const [open, setOpen] = useState(false);
  const [latest, setLatest] = useState<Notification[]>();
  const [failed, setFailed] = useState(false);
  // Belongs to one answer of the server: a page rendered later knows better
  const [polled, setPolled] = useState<{ after: Promise<number>; count: number }>();
  const [news, setNews] = useState("");

  useEffect(() => {
    let known: number | Promise<number> = count;
    return poll(async () => {
      try {
        const now = (await ask<{ count: number }>(`/${locale}/notifications/count`)).count;
        // Said aloud only when it went up
        setNews(now > (await known) ? t("unreadCount", { count: now, n: formatNumber(now, locale) }) : "");
        known = now;
        setPolled({ after: count, count: now });
        return true;
      } catch (error) {
        // Signed out: nothing more to ask for
        if ((error as Error).cause === 401) return false;
        throw error;
      }
    });
  }, [count, locale, t]);

  async function load() {
    try {
      setLatest(await ask<Notification[]>(`/${locale}/notifications/latest`));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  async function markAndLoad(previous: FormState, form: FormData) {
    const state = await markRead(previous, form);
    if (state.done) await load();
    return state;
  }

  return (
    <>
      <Link
        href="/notifications"
        prefetch={false}
        title={t("title")}
        aria-haspopup="dialog"
        aria-expanded={open}
        // The browser closes an open panel before the click arrives, which would open it again
        onPointerDown={() => (wasOpen.current = panel.current!.matches(":popover-open"))}
        onClick={(event) => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          panel.current!.togglePopover(wasOpen.current ? false : undefined);
          wasOpen.current = false;
        }}
        className="button-quiet relative aspect-square px-0 [anchor-name:--bell]"
      >
        <Icon name="bell" className="size-5" />
        <span className="sr-only">{t("title")}</span>
        {/* Around the count only: without JavaScript nothing inside would ever show */}
        <Suspense>
          <Unread initial={count} newer={polled?.after === count ? polled.count : undefined} />
        </Suspense>
      </Link>
      <span role="status" className="sr-only">
        {news}
      </span>
      <div
        ref={panel}
        popover="auto"
        role="dialog"
        aria-labelledby={id}
        tabIndex={-1}
        onToggle={(event) => {
          // Those of buttons inside do not count
          if (event.target !== event.currentTarget) return;
          setOpen(event.newState === "open");
          if (event.newState !== "open") return;
          event.currentTarget.focus();
          void load();
        }}
        onClick={(event) => (event.target as Element).closest("a") && event.currentTarget.hidePopover()}
        className="popover max-h-[min(36rem,80dvh)] w-[min(26rem,calc(100vw-1rem))] overflow-y-auto p-3 outline-none [position-anchor:--bell]"
      >
        <div className="mb-3 flex items-center gap-2 ps-1">
          <h2 id={id} className="me-auto text-lg">
            {t("title")}
          </h2>
          <Link href="/notifications" className="link text-sm">
            {t("all")}
          </Link>
          <IconButton icon="close" label={t("close")} onClick={() => panel.current!.hidePopover()} />
        </div>
        {failed ? (
          <Notice tone="danger" role="alert">
            {t("failed")}
          </Notice>
        ) : !latest ? (
          <div className="grid gap-3 p-1">
            <span className="sr-only">{t("loading")}</span>
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : latest.length === 0 ? (
          <EmptyState icon="bell" title={t("none")} text={t("noneText")} />
        ) : (
          <NotificationList notifications={latest} action={markAndLoad} />
        )}
      </div>
    </>
  );
}

/** The number on the bell, and a part of its name. */
function Unread({ initial, newer }: { initial: Promise<number>; newer?: number }) {
  const t = useTranslations("notifications");
  const locale = useLocale();
  const first = use(initial);
  const count = newer ?? first;
  if (count === 0) return null;
  return (
    <>
      <span className="sr-only">{t("unreadCount", { count, n: formatNumber(count, locale) })}</span>
      <span aria-hidden="true" className="absolute -end-0.5 top-0 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-accent px-1 text-xs font-semibold text-on-accent">
        {count > 99 ? "99+" : count}
      </span>
    </>
  );
}
