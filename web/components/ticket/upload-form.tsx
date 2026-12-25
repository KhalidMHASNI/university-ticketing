"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { showChanges } from "@/app/[locale]/(app)/tickets/actions";
import { Notice } from "@/components/ui/notice";
import { formatNumber } from "@/lib/format";
import { FilePicker, useFiles } from "./file-picker";

interface UploadFormProps {
  number: number;
  /** How many more files the ticket takes */
  room: number;
  internal: boolean;
  /** An inactive form is hidden, unless it still holds files that were not sent */
  active: boolean;
}

/** Sends the files one by one and shows how far they are. Without JavaScript the browser sends one, and the page says the outcome. */
export function UploadForm({ number, room, internal, active }: UploadFormProps) {
  const t = useTranslations("files");
  const locale = useLocale();
  const params = useSearchParams();
  const { files, ready, add, remove, send } = useFiles(room);
  const [isBusy, setBusy] = useState(false);
  const [sent, setSent] = useState<number>();
  const outcome = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (sent !== undefined) outcome.current?.focus();
  }, [sent]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (isBusy || ready.length === 0) return;
    setBusy(true);
    setSent(undefined);
    setSent(await send(number, internal));
    setBusy(false);
    // Takes the outcome of an earlier try out of the address
    const query = new URLSearchParams(window.location.search);
    query.delete("file");
    query.delete("missing");
    window.history.replaceState(null, "", `${window.location.pathname}${query.size > 0 ? `?${query}` : ""}`);
    // Not router.refresh(): without a connection it loads the page anew, and what was typed in it is gone
    await showChanges().catch(() => {});
  }

  if (!active && files.length === 0) return null;
  return (
    <form
      method="post"
      action={`/api/tickets/${number}/attachments${params.size > 0 ? `?${params}` : ""}`}
      encType="multipart/form-data"
      onSubmit={submit}
      className="mt-4 print:hidden"
    >
      {internal && <input type="hidden" name="internal" value="true" />}
      <div ref={outcome} tabIndex={-1} role="status" className="rounded-md">
        {sent !== undefined && (
          <Notice tone={files.length > 0 ? "warning" : "success"} className="mb-3 animate-rise">
            {t("sent", { count: sent, n: formatNumber(sent, locale) })} {files.length > 0 && t("sentPartly")}
          </Notice>
        )}
      </div>
      {room > 0 || files.length > 0 ? (
        <>
          <FilePicker name="file" files={files} add={add} remove={remove} internal={internal} disabled={isBusy} />
          <button
            disabled={isBusy}
            className={`button-secondary mt-3 ${ready.length > 0 ? "" : "hidden noscript:inline-flex"}`}
          >
            {isBusy && <span aria-hidden="true" className="size-3.5 animate-spin rounded-full border-2 border-current border-e-transparent" />}
            {t(internal ? "saveInternal" : "send", { count: ready.length, n: formatNumber(ready.length, locale) })}
          </button>
        </>
      ) : (
        <p className="text-sm">{t("full")}</p>
      )}
    </form>
  );
}
