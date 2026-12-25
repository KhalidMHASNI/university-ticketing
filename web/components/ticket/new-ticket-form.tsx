"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { createTicket, openTicket } from "@/app/[locale]/(app)/tickets/actions";
import { ActionForm, RequestId, SubmitButton } from "@/components/form";
import type { FormAction } from "@/lib/form";
import { MAX_FILES } from "@/lib/files";
import { FilePicker, useFiles } from "./file-picker";

/** Opens a ticket, then sends its files to it: too large for a server action, and a ticket must exist to hold them. */
export function NewTicketForm({ requestId, requesterId, children }: { requestId: string; requesterId?: string; children: ReactNode }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const files = useFiles(MAX_FILES);

  const createWithFiles: FormAction = async (previous, form) => {
    if (files.files.length === 0 && !previous.created) return createTicket(previous, form);
    // Pressed again while the page of the new ticket is on its way: go on with it rather than open a second one
    const state = previous.created ? previous : await openTicket(previous, form);
    if (!state.created) return state;
    const missing = files.files.length - (await files.send(state.created, false));
    // The ticket is there whatever became of its files, and its page says how many are missing
    router.push(`/${locale}/tickets/${state.created}${missing > 0 ? `?missing=${missing}` : ""}`);
    return state;
  };

  return (
    // On the server the action itself, which is what makes the form work without JavaScript
    <ActionForm action={typeof window === "undefined" ? createTicket : createWithFiles} draft={`ticket${requesterId ?? ""}`} className="grid gap-5">
      <RequestId value={requestId} />
      {requesterId && <input type="hidden" name="requesterId" value={requesterId} />}
      {children}
      <section aria-labelledby="new-ticket-files">
        <h2 id="new-ticket-files" className="mb-1 text-sm">
          {t("files.title")}
        </h2>
        <p className="hidden text-sm text-muted noscript:block">{t("files.later")}</p>
        <div className="noscript:hidden">
          <LockedPicker {...files} />
        </div>
      </section>
      <div>
        <SubmitButton>{t("newTicket.submit")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

function LockedPicker({ files, add, remove }: ReturnType<typeof useFiles>) {
  const { pending } = useFormStatus();
  return <FilePicker files={files} add={add} remove={remove} disabled={pending} />;
}
