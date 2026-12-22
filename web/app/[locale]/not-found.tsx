import { useTranslations } from "next-intl";
import { Message } from "@/components/message";
import { Sheet } from "@/components/sheet";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  const t = useTranslations("failures");
  return (
    <Sheet>
      <title>{t("notFound.title")}</title>
      <Message title={t("notFound.title")} text={t("notFound.text")}>
        <Link href="/" className="button">
          {t("backHome")}
        </Link>
      </Message>
    </Sheet>
  );
}
