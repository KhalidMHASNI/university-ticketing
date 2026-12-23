import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/lib/format";
import { ButtonLink } from "./button";
import { LinkPending } from "./link-pending";

interface PaginationProps {
  /** Starts at 1 */
  page: number;
  totalPages: number;
  href: (page: number) => string;
}

export function Pagination({ page, totalPages, href }: PaginationProps) {
  const t = useTranslations("tickets");
  const locale = useLocale();
  if (totalPages <= 1) return null;
  return (
    <nav aria-label={t("pages")} className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <span className="text-sm text-muted">
        {t("page", { page: formatNumber(page, locale), total: formatNumber(totalPages, locale) })}
      </span>
      <span className="flex gap-2">
        {page > 1 && (
          <ButtonLink href={href(page - 1)} icon="back">
            {t("previous")}
            <LinkPending />
          </ButtonLink>
        )}
        {page < totalPages && (
          <ButtonLink href={href(page + 1)} icon="next" className="flex-row-reverse">
            {t("next")}
            <LinkPending />
          </ButtonLink>
        )}
      </span>
    </nav>
  );
}
