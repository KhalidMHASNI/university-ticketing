"use client";

import { useTranslations } from "next-intl";
import { Message } from "@/components/message";
import { Sheet } from "@/components/sheet";

export default function ErrorPage({ retry }: { retry: () => void }) {
  const t = useTranslations("failures");
  return (
    <Sheet>
      <title>{t("unexpected.title")}</title>
      <Message title={t("unexpected.title")} text={t("unexpected.text")}>
        <button type="button" className="button" onClick={() => retry()}>
          {t("retry")}
        </button>
      </Message>
    </Sheet>
  );
}
