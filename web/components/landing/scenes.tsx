import { getTranslations } from "next-intl/server";
import { StatusIcon } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { Star } from "@/components/ui/star";
import { routing } from "@/i18n/routing";

/** Three true pieces of the product. They are pictures: what they show is said in the text beside them. */
export async function Scenes() {
  const t = await getTranslations("landing.scenes");
  const demo = await getTranslations("landing.demo");
  return (
    <div className="mx-auto grid w-full max-w-[90rem] gap-y-28 overflow-x-clip px-4 py-24 sm:px-6 lg:gap-y-40 lg:py-36 xl:px-12">
      <section className="grid items-center gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Words title={t("search.title")} text={t("search.text")} />
        <div className="scene overflow-hidden rounded-lg bg-surface shadow-overlay" aria-hidden="true">
          <p className="flex items-center gap-3 border-b border-line px-6 py-5 text-xl">
            <Icon name="search" className="size-6 text-muted" />
            <span className="border-e-2 border-accent pe-0.5">{t("search.typed")}</span>
          </p>
          <ul className="p-2.5">
            {(["a", "b", "c"] as const).map((key, index) => (
              <li key={key} className={`scene flex items-center gap-3.5 rounded-md px-3.5 py-3.5 ${index === 0 ? "bg-accent-soft" : ""}`}>
                {key === "c" ? <Icon name="book" className="size-5 text-muted" /> : <StatusIcon status={index ? "RESOLVED" : "IN_PROGRESS"} className="size-5" />}
                <span className="min-w-0 grow truncate font-medium">{t(`search.${key}`)}</span>
                <span className="text-sm text-muted">{key === "c" ? "" : index ? 187 : 214}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="grid items-center gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="lg:order-1">
          <Words title={t("due.title")} text={t("due.text")} />
        </div>
        <Days />
      </section>

      <section>
        <div className="max-w-3xl">
          <Words title={t("languages.title")} text={t("languages.text")} />
        </div>
        <div className="mt-12 grid gap-4 md:grid-cols-3" aria-hidden="true">
          {(await Promise.all(routing.locales.map(async (locale) => ({ locale, t: await getTranslations({ locale }) })))).map(({ locale, t }, index) => (
            <div
              key={locale}
              lang={locale}
              dir={locale === "ar" ? "rtl" : "ltr"}
              className={`scene ${["", "md:z-1 md:mt-10", "md:mt-3"][index]} rounded-lg p-6 shadow-overlay ${index === 1 ? "stage" : "bg-surface"}`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold">
                <StatusIcon status="IN_PROGRESS" />
                {t("statuses.IN_PROGRESS")}
              </div>
              <p lang="und" dir="auto" className="mt-3 min-h-14 text-start font-display text-xl font-bold">
                {demo("subject")}
              </p>
              <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 text-sm">
                <div>
                  <dt className="text-muted">{t("tickets.priority")}</dt>
                  <dd className="font-semibold text-high">{t("priorities.HIGH")}</dd>
                </div>
                <div>
                  <dt className="text-muted">{t("tickets.assignee")}</dt>
                  <dd className="font-semibold">{demo("agent")}</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Words({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h2 className="text-3xl sm:text-4xl">{title}</h2>
      <p className="mt-4 max-w-[52ch] text-lg text-muted">{text}</p>
    </div>
  );
}

const days = ["thursday", "friday", "saturday", "sunday", "monday"] as const;
// Where the time runs in each day: from the opening on Thursday to the due date on Monday
const runs = { thursday: "ms-[55%]", friday: "", saturday: "hidden", sunday: "hidden", monday: "me-[50%]" };

async function Days() {
  const t = await getTranslations("landing.scenes.due");
  return (
    <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5" aria-hidden="true">
      {days.map((day) => {
        const isClosed = runs[day] === "hidden";
        return (
          <div key={day} className={`scene flex h-52 min-w-0 flex-col rounded-md p-2.5 sm:h-64 sm:p-4 ${isClosed ? "bg-hover text-muted" : "bg-surface shadow-panel"}`}>
            <p className="truncate font-display font-bold sm:text-lg">{t(`days.${day}`)}</p>
            <div className="mt-auto">
              {day === "monday" && <Star spark className="mb-3 size-9 text-accent sm:size-12" />}
              <p className="truncate text-xs font-medium sm:text-sm">{isClosed ? t("closed") : day === "thursday" ? t("opened") : day === "monday" ? t("due") : " "}</p>
              <div className={`mt-2 h-2.5 rounded-full ${isClosed ? "" : "bg-hover"}`}>
                <div className={`h-full rounded-full bg-brand ${runs[day]}`} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
