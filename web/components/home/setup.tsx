import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { formatNumber } from "@/lib/format";
import type { setup } from "@/lib/home";

const steps = [
  { step: "entity", href: "/admin/entities" },
  { step: "person", href: "/admin/users" },
  { step: "article", href: "/admin/articles" },
] as const;

/** The first steps of a new installation, in the order in which they are possible. */
export function Setup({ steps: done, unattached }: Pick<ReturnType<typeof setup>, "steps" | "unattached">) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  // Whether there are articles is not asked: that step can wait
  const isDone = (step: (typeof steps)[number]["step"]) => step !== "article" && done[step];
  const next = steps.find(({ step }) => !isDone(step))?.step;
  return (
    <Panel flush title={t("setup.title")} description={t("setup.text")}>
      <ol className="border-t border-line">
        {steps.map(({ step, href }, index) => (
          <li key={step} className="flex flex-wrap items-start gap-x-4 gap-y-3 border-b border-line px-5 py-4 last:border-0">
            <span className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${step === next ? "bg-accent text-on-accent" : "bg-closed-soft text-closed"}`}>
              {isDone(step) ? <Icon name="check" className="size-4" /> : formatNumber(index + 1, locale)}
            </span>
            <div className="min-w-0 grow basis-56">
              <h3 className="text-base">{t(`setup.${step}.title`)}</h3>
              <p className="max-w-[65ch] text-sm text-muted">{t(`setup.${step}.text`)}</p>
              {step === "person" && unattached > 0 && (
                <p className="mt-1 text-sm font-semibold">{t("unattached", { count: unattached, n: formatNumber(unattached, locale) })}</p>
              )}
            </div>
            {isDone(step) ? (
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
