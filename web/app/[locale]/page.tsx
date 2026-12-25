import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { signInWithKeycloak } from "@/app/actions";
import { Frame } from "@/components/shell/frame";
import { Notice } from "@/components/ui/notice";
import { Courtyard, Star } from "@/components/zellige";
import { redirect } from "@/i18n/navigation";
import { isTicketNumber } from "@/lib/form";
import { readPreference } from "@/lib/preferences";
import { readTokens } from "@/lib/tokens";

export default async function LandingPage({ searchParams }: PageProps<"/[locale]">) {
  const { error, ticket: asked } = await searchParams;
  // Set by proxy.ts for somebody who opens a ticket before signing in, from a receipt for example
  const ticket = typeof asked === "string" && isTicketNumber(asked) ? asked : undefined;
  if (await readTokens(await headers())) redirect({ href: ticket ? `/tickets/${ticket}` : "/home", locale: await getLocale() });
  const t = await getTranslations("landing");

  return (
    <Frame theme={readPreference("theme", (await cookies()).get("theme")?.value)} aside={<Journey />}>
      <div className="my-auto">
        <h1 className="max-w-[16ch] font-display text-4xl sm:text-5xl 2xl:text-6xl">{t("title")}</h1>
        <p className="mt-5 max-w-[48ch] text-lg text-muted">{t("intro")}</p>
        {error && (
          <Notice tone="danger" role="alert" className="mt-6">
            {t("failed")}
          </Notice>
        )}
        {ticket && <Notice className="mt-6">{t("toTicket", { number: ticket })}</Notice>}
        <form action={signInWithKeycloak} className="mt-8">
          {ticket && <input type="hidden" name="ticket" value={ticket} />}
          <button className="button min-h-12 px-7 text-lg">{t("signIn")}</button>
        </form>
        {/* Here, because the help centre is behind the password */}
        <details className="mt-5 max-w-[52ch]">
          <summary className="link w-fit py-1">{t("forgotten")}</summary>
          <ol className="mt-2 grid list-decimal gap-1.5 ps-5">
            {(["ask", "tell", "receive"] as const).map((step) => (
              <li key={step}>{t(`forgottenSteps.${step}`)}</li>
            ))}
          </ol>
          <p className="mt-2 text-sm text-muted">{t("forgottenNever")}</p>
        </details>
      </div>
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

const steps = ["NEW", "IN_PROGRESS", "WAITING", "RESOLVED"] as const;
const colors = { NEW: "text-new", IN_PROGRESS: "text-progress", WAITING: "text-waiting", RESOLVED: "text-resolved" };

/** Through the arch: every entity's way leads to one star, and from there a ticket goes from stop to stop. */
function Journey() {
  const t = useTranslations("landing");
  const names = useTranslations("statuses");
  return (
    <aside className="mx-auto w-full max-w-[36rem] shrink-0 2xl:max-w-[42rem] self-end px-3 pt-8 sm:px-8 lg:w-[46%] lg:px-6 xl:px-10">
      <Courtyard>
        <h2 className="-mt-6 px-6 pb-5 text-center text-xl">{t("journey")}</h2>
        <ol className="px-5 pb-8 sm:px-6">
          {steps.map((status) => (
            <li
              key={status}
              className="journey-stop relative pb-6 before:absolute before:start-3.5 before:top-2 before:-bottom-2 before:w-1.5 before:tile-column before:-translate-x-1/2 before:bg-tile-saffron last:pb-0 last:before:hidden rtl:before:translate-x-1/2 @md:before:start-1/2"
            >
              <div className="relative grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 @md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                <span className="row-span-2 grid size-7 place-items-center self-start bg-console text-tile-saffron @md:col-start-2 @md:row-start-1">
                  <Star className="size-7" />
                </span>
                <h3 className={`text-base text-balance @md:col-start-1 @md:row-start-1 @md:text-end ${colors[status]}`}>{names(status)}</h3>
                <p className="mt-0.5 text-sm text-muted @md:col-start-3 @md:row-start-1">{t(`steps.${status}`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </Courtyard>
    </aside>
  );
}
