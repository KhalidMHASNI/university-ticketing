import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { formatNumber } from "@/lib/format";
import type { Setup as SetupState } from "@/lib/api";

const steps = [
  { step: "entities", href: "/admin/entities" },
  { step: "people", href: "/admin/users" },
  { step: "calendar", href: "/admin/calendar" },
  { step: "timeLimits", href: "/admin/sla", optional: true },
  { step: "article", href: "/admin/articles", optional: true },
] as const;

/** The first steps of a new installation, in the order in which they are possible. Ticked when somebody did them, not when an example is there. */
export function Setup({ done }: { done: SetupState }) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const { unattached } = done;
  const next = steps.find(({ step }) => !done[step])?.step;
  return (
    <Panel flush title={t("setup.title")} description={t("setup.text")}>
      <ol className="border-t border-line">
        {steps.map(({ step, href, ...rest }, index) => (
          <li key={step} className="flex flex-wrap items-start gap-x-4 gap-y-3 border-b border-line px-5 py-4 last:border-0">
            <span className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${step === next ? "bg-accent text-on-accent" : "bg-closed-soft text-closed"}`}>
              {done[step] ? <Icon name="check" className="size-4" /> : formatNumber(index + 1, locale)}
            </span>
            <div className="min-w-0 grow basis-56">
              <h3 className="text-base">
                {t(`setup.${step}.title`)}
                {"optional" in rest && <span className="ms-2 text-sm font-normal text-muted">{t("setup.optional")}</span>}
              </h3>
              <p className="max-w-[65ch] text-sm text-muted">{t(`setup.${step}.text`)}</p>
              {step === "people" && unattached > 0 && (
                <p className="mt-1 text-sm font-semibold">{t("unattached", { count: unattached, n: formatNumber(unattached, locale) })}</p>
              )}
            </div>
            {done[step] ? (
              <Badge tone="success">{t("setup.done")}</Badge>
            ) : (
              <ButtonLink href={href} variant={step === next ? "primary" : "secondary"}>
                {t(`setup.${step}.action`)}
              </ButtonLink>
            )}
          </li>
        ))}
      </ol>
    </Panel>
  );
}
