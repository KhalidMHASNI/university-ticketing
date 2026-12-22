import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Message } from "./message";

export function NotFoundMessage() {
  const t = useTranslations("failures");
  return (
    <>
      <title>{t("notFound.title")}</title>
      <Message title={t("notFound.title")} text={t("notFound.text")}>
        <Link href="/" className="button">
          {t("backHome")}
        </Link>
      </Message>
    </>
  );
}
