import { useTranslations } from "next-intl";
import { Notice } from "@/components/ui/notice";

/** After something was added or deleted on its own page, the list says so. */
export function Outcome({ kind, done }: { kind: "templates" | "announcements" | "articles"; done?: string | string[] }) {
  const t = useTranslations(kind);
  if (done !== "created" && done !== "deleted") return null;
  return (
    <Notice tone="success" role="status" className="mb-4 animate-rise">
      {t(done)}
    </Notice>
  );
}
