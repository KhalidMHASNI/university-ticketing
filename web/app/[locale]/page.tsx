import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { signInWithKeycloak } from "@/app/actions";
import { Frame } from "@/components/shell/frame";
import { StatusBadge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/notice";
import { redirect } from "@/i18n/navigation";
import { readPreference } from "@/lib/preferences";
import { readTokens } from "@/lib/tokens";

export default async function LandingPage({ searchParams }: PageProps<"/[locale]">) {
  if (await readTokens(await headers())) redirect({ href: "/home", locale: await getLocale() });
  const t = await getTranslations("landing");
  const { error } = await searchParams;

  return (
    <Frame theme={readPreference("theme", (await cookies()).get("theme")?.value)} aside={<Journey />}>
      <h1 className="max-w-[18ch] text-4xl sm:text-5xl">{t("title")}</h1>
      <p className="mt-5 max-w-[48ch] text-lg text-muted">{t("intro")}</p>
      {error && (
        <Notice tone="danger" role="alert" className="mt-6">
          {t("failed")}
        </Notice>
      )}
      <form action={signInWithKeycloak} className="mt-8">
        <button className="button min-h-12 px-7 text-lg">{t("signIn")}</button>
      </form>
      <dl className="mt-14 grid gap-x-8 gap-y-5 border-t border-line pt-6 sm:grid-cols-3">
        {(["who", "account", "first"] as const).map((key) => (
          <div key={key}>
            <dt className="text-sm font-semibold">{t(key)}</dt>
            <dd className="mt-1 text-sm text-muted">{t(`${key}Text`)}</dd>
          </div>
        ))}
      </dl>
    </Frame>
  );
}

const branches = [1, 2, 3, 4, 5, 6, 7, 8];
const steps = ["NEW", "IN_PROGRESS", "WAITING", "RESOLVED"] as const;

/** Every entity has its line, they join into one, and that one goes through the states of a ticket. */
function Journey() {
  const t = useTranslations("landing");
  return (
    <aside className="console journey shrink-0 overflow-hidden px-6 pb-12 sm:px-10 lg:w-[44%] xl:px-16">
      <div className="mx-auto flex h-full max-w-md flex-col">
        <div className="relative h-64 shrink-0 sm:h-72 lg:h-auto lg:min-h-64 lg:grow">
          {/* Placed from the bottom up, so that the lines always come out of the top edge. In rem, like the steps they lead to. */}
          <svg viewBox="0 0 448 900" className="absolute bottom-0 start-0 h-[56.25rem] w-[28rem] max-w-none rtl:-scale-x-100" fill="none" strokeWidth="2" aria-hidden="true">
            {branches.map((branch) => (
              <g key={branch}>
                <path className="stroke-line" d={line(branch)} />
                <path className="journey-signal stroke-accent" pathLength="100" d={line(branch)} />
              </g>
            ))}
            <path className="stroke-accent" strokeWidth="4" d="M10 0V900" />
          </svg>
          <h2 className="absolute start-9 bottom-1 text-2xl">{t("journey")}</h2>
        </div>
        <ol className="relative grid shrink-0 gap-7 ps-9 pt-6">
          {steps.map((status) => (
            <li key={status} className="relative before:absolute before:-start-7 before:-top-7 before:bottom-0 before:w-1 before:bg-accent last:before:bottom-auto last:before:h-9">
              <span className="absolute -start-9 top-0.5 grid size-5 place-items-center rounded-full bg-console">
                <span className="size-3.5 rounded-full border-3 border-accent" />
              </span>
              <div className="journey-stop">
                <StatusBadge status={status} />
                <p className="mt-1.5 max-w-[42ch] text-sm text-muted">{t(`steps.${status}`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </aside>
  );
}

/** Straight down, then slanted into the main line; the further away, the lower it joins. */
function line(branch: number) {
  const x = 10 + branch * 30;
  return `M${x} 0V${600 - branch * 4}L10 ${600 - branch * 4 + branch * 30}`;
}
