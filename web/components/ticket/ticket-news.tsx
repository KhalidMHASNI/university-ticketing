"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Toast } from "@/components/ui/toast";
import { formatNumber } from "@/lib/format";
import { getJson, poll } from "@/lib/polling";
import type { TicketState } from "@/lib/ticket-state";

/** Says that the ticket went on since this page was made. Nothing moves until the reader wants to see it. */
export function TicketNews({ number, seen }: { number: number; seen: TicketState }) {
  const t = useTranslations("ticket");
  const locale = useLocale();
  const router = useRouter();
  const { messages, rest } = seen;
  const page = `${messages} ${rest}`;
  // Belongs to one state of the page: one that was rendered later knows better
  const [latest, setLatest] = useState<TicketState & { page: string }>();
  const goTo = useRef<string>(undefined);

  useEffect(
    () => poll(async () => setLatest({ ...(await getJson<TicketState>(`/${locale}/tickets/${number}/state`)), page })),
    [locale, number, page],
  );
  useEffect(() => {
    if (goTo.current) document.getElementById(goTo.current)?.focus();
    goTo.current = undefined;
  }, [page]);
  const close = useCallback(() => setLatest(undefined), []);

  if (latest?.page !== page || (latest.messages === messages && latest.rest === rest)) return null;
  const count = latest.messages - messages;
  return (
    <Toast tone="info" onClose={close}>
      {count > 0 ? t("newMessages", { count, n: formatNumber(count, locale) }) : t("changed")}{" "}
      <button
        type="button"
        onClick={() => {
          // Messages are numbered from 1 for each reader
          goTo.current = count > 0 ? `message-${messages + 1}` : "content";
          router.refresh();
        }}
        className="font-semibold underline"
      >
        {t("showNews")}
      </button>
    </Toast>
  );
}
