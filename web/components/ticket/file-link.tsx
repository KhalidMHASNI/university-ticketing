import { useLocale } from "next-intl";
import type { Attachment } from "@/lib/files";

/** Not a <Link>: it leads to a download, not to a page. */
export function FileLink({ file, number }: { file: Attachment; number: number }) {
  return (
    <a href={`/${useLocale()}/tickets/${number}/files/${file.id}`} className={`link [overflow-wrap:anywhere] ${file.internal ? "text-note decoration-note/40 hover:decoration-note" : ""}`}>
      <bdi>{file.fileName}</bdi>
    </a>
  );
}
