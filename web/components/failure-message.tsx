import { useTranslations } from "next-intl";
import { signInWithKeycloak } from "@/app/actions";
import type { Failure } from "@/lib/api";
import { Message } from "./message";
import { RetryButton } from "./retry-button";

/** Shown in place of a page whose data the API did not give. */
export function FailureMessage({ failure }: { failure: Failure }) {
  const t = useTranslations();
  return (
    <Message title={t(`failures.${failure}.title`)} text={t(`failures.${failure}.text`)}>
      {failure === "unauthorized" ? (
        <form action={signInWithKeycloak}>
          <button className="button">{t("landing.signIn")}</button>
        </form>
      ) : (
        <RetryButton label={t("failures.retry")} />
      )}
    </Message>
  );
}
