import { useTranslations } from "next-intl";
import { Notice } from "./ui/notice";

export function NoEntityNotice() {
  const t = useTranslations("home");
  return (
    <Notice tone="warning" title={t("noEntityTitle")} className="mb-6">
      {t("noEntityText")}
    </Notice>
  );
}
