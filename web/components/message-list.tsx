import { useTranslations } from "next-intl";
import type { Message } from "@/lib/api";
import { Avatar } from "./ui/avatar";
import { Icon } from "./ui/icon";
import { Time } from "./ui/time";

export function MessageList({ messages }: { messages: Message[] }) {
  const t = useTranslations("ticket");
  if (messages.length === 0) return <p className="text-sm text-muted">{t("noMessages")}</p>;
  return (
    <ol className="grid gap-3">
      {messages.map(({ id, author, body, internal, createdAt }) => (
        <li key={id} className={internal ? "internal-note" : "panel p-4"}>
          {internal && (
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-note">
              <Icon name="lock" className="size-4" />
              {t("note")}
            </p>
          )}
          <p className="flex flex-wrap items-center gap-x-2.5">
            <Avatar name={author.name} />
            <bdi className="font-semibold">{author.name}</bdi>
            <span className={`text-sm ${internal ? "" : "text-muted"}`}>
              <Time value={createdAt} />
            </span>
          </p>
          <p dir="auto" className="user-text mt-2.5">
            {body}
          </p>
        </li>
      ))}
    </ol>
  );
}
