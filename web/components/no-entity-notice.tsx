import { useTranslations } from "next-intl";

export function NoEntityNotice() {
  const t = useTranslations("home");
  return (
    <section className="mt-6 border-s-4 border-carbon bg-copy-yellow px-4 py-3">
      <h2 className="font-bold">{t("noEntityTitle")}</h2>
      <p className="mt-1 max-w-[75ch]">{t("noEntityText")}</p>
    </section>
  );
}
