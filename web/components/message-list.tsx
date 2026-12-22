import { useTranslations } from "next-intl";
import type { Message } from "@/lib/api";
import { DateTime } from "./date-time";

export function MessageList({ messages }: { messages: Message[] }) {
  const t = useTranslations("ticket");
  if (messages.length === 0) return <p className="mt-2 text-muted">{t("noMessages")}</p>;
  return (
    <ol className="mt-3 grid gap-3">
      {messages.map(({ id, author, body, internal, createdAt }) => (
        <li key={id} className={internal ? "internal-note" : "border border-line p-4"}>
          {internal && (
            <p className="mb-1 flex items-center gap-2 text-sm font-bold">
              <svg viewBox="0 0 20 20" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M4 9h12v8H4zM7 9V6a3 3 0 0 1 6 0v3" />
              </svg>
              {t("note")}
            </p>
          )}
          <p className="flex flex-wrap gap-x-3">
            <bdi className="font-semibold">{author.name}</bdi>
            <span className={internal ? "" : "text-muted"}>
              <DateTime value={createdAt} />
            </span>
          </p>
          <p dir="auto" className="user-text mt-1">
            {body}
          </p>
        </li>
      ))}
    </ol>
  );
}
