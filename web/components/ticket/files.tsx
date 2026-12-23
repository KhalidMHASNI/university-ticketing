import { useLocale, useTranslations } from "next-intl";
import { deleteFile } from "@/app/[locale]/(app)/tickets/actions";
import { ActionForm, SubmitButton } from "@/components/form";
import { Icon } from "@/components/ui/icon";
import { Time } from "@/components/ui/time";
import type { TicketDetail, User } from "@/lib/api";
import { type Attachment, MAX_FILES } from "@/lib/files";
import { formatSize } from "@/lib/format";
import { FileLink } from "./file-link";
import { UploadForm } from "./upload-form";

/**
 * The files that everybody on the ticket sees, or the internal ones. Never both in one list, nor in one form with a
 * switch that could be in the wrong position: the same rule as for a reply and a note.
 */
export function Files({ ticket, me, internal = false }: { ticket: TicketDetail; me: User; internal?: boolean }) {
  const t = useTranslations("files");
  const files = ticket.attachments.filter((file) => file.internal === internal);
  const isOpen = ticket.status !== "CLOSED";
  return (
    <>
      <ActionForm action={deleteFile.bind(null, ticket.number)} done={t("deleted")}>
        {files.length === 0 ? (
          <p className={`text-sm ${internal ? "" : "text-muted"}`}>{t(internal ? "noneInternal" : "none")}</p>
        ) : (
          <ul className="grid gap-3">
            {files.map((file) => (
              <li key={file.id}>
                <FileRow file={file} number={ticket.number} canDelete={isOpen && (me.role === "ADMIN" || file.author.id === me.id)} />
              </li>
            ))}
          </ul>
        )}
      </ActionForm>
      <UploadForm number={ticket.number} room={MAX_FILES - files.length} internal={internal} active={isOpen} />
    </>
  );
}

function FileRow({ file, number, canDelete }: { file: Attachment; number: number; canDelete: boolean }) {
  const t = useTranslations("files");
  const locale = useLocale();
  return (
    <div className="flex items-start gap-2.5">
      <Icon name={file.internal ? "lock" : "clip"} className={`mt-1 size-4.5 ${file.internal ? "text-note" : "text-muted"}`} />
      <div className="min-w-0 grow">
        <FileLink file={file} number={number} />
        <p className={`flex flex-wrap gap-x-3 text-sm ${file.internal ? "" : "text-muted"}`}>
          <span>{formatSize(file.size, locale)}</span>
          <bdi>{file.author.name}</bdi>
          <Time value={file.createdAt} />
        </p>
        {canDelete && (
          <details>
            <summary className="w-fit py-1 text-sm font-medium text-danger">
              {t("delete")}
              <span className="sr-only"> {file.fileName}</span>
            </summary>
            <p className="mt-1 mb-2 text-sm">{t("deleteWarning")}</p>
            <SubmitButton name="id" value={file.id} className="button-danger">
              {t("deleteConfirm")}
            </SubmitButton>
          </details>
        )}
      </div>
    </div>
  );
}
