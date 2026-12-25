import { getLocale, getTranslations } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { signInWithKeycloak } from "@/app/actions";
import { Scenes } from "@/components/landing/scenes";
import { Showpiece } from "@/components/landing/showpiece";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Brand } from "@/components/shell/brand";
import { ThemeSwitch } from "@/components/shell/preferences";
import { Notice } from "@/components/ui/notice";
import { isolate } from "@/lib/format";
import { readPreference } from "@/lib/preferences";
import { ASKED, pageAfterSignIn } from "@/lib/return";
import { readTokens } from "@/lib/tokens";

const steps = ["NEW", "IN_PROGRESS", "WAITING", "RESOLVED"] as const;
const SUBJECT_NUMBER = "214";

export default async function LandingPage({ searchParams }: PageProps<"/[locale]">) {
  const received = await headers();
  if (await readTokens(received)) redirect(pageAfterSignIn(received.get(ASKED), await getLocale()));
  const t = await getTranslations("landing");
  const all = await getTranslations();
  const { error, next } = await searchParams;
  const button = "button-spark min-h-13 rounded-md px-8 text-base";

  return (
    <div className="relative">
      <header className="absolute inset-x-0 top-0 z-2 scheme-dark text-ink">
        <div className="mx-auto flex w-full max-w-[90rem] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-5 sm:px-6 xl:px-12">
          <Brand className="text-2xl [&_.mark]:size-10 [&_.mark]:text-white" />
          <LanguageSwitcher />
        </div>
      </header>
      <main>
        <Showpiece
          steps={steps.map((status) => ({ status, name: all(`statuses.${status}`), text: t(`steps.${status}`) }))}
          ticket={{
            number: all("ticketList.number", { number: SUBJECT_NUMBER }),
            entity: t("demo.entity"),
            requester: t("demo.requester"),
            agent: t("demo.agent"),
            subject: t("demo.subject"),
            ask: t("demo.ask"),
            taken: isolate(t("demo.taken")),
            question: t("demo.question"),
            done: t("demo.done"),
          }}
          labels={{ journey: t("journey"), pause: t("pause"), play: t("play") }}
        >
          <h1 className="max-w-[12ch] text-5xl sm:text-6xl xl:text-7xl">{t("title")}</h1>
          <p className="mt-6 mb-9 max-w-[46ch] text-lg text-ink/90 sm:text-xl">{t("intro")}</p>
          {error && (
            <Notice tone="danger" role="alert" className="mb-6 max-w-lg">
              {t("failed")}
            </Notice>
          )}
          {next && !error && (
            <Notice role="status" className="mb-6 max-w-lg">
              {t("signInFirst")}
            </Notice>
          )}
          <form id="sign-in" action={signInWithKeycloak}>
            <button className={button}>{t("signIn")}</button>
          </form>
          {/* Here, because the help centre is behind the password */}
          <details className="mt-5 max-w-[52ch]">
            <summary className="link w-fit py-1">{t("forgotten")}</summary>
            <ol className="mt-2 grid list-decimal gap-1.5 ps-5">
              {(["ask", "tell", "receive"] as const).map((step) => (
                <li key={step}>{t(`forgottenSteps.${step}`)}</li>
              ))}
            </ol>
            <p className="mt-2 text-sm text-ink/80">{t("forgottenNever")}</p>
          </details>
        </Showpiece>

        <Scenes />

        <section className="stage">
          <div className="mx-auto grid w-full max-w-[90rem] items-center gap-x-16 gap-y-12 px-4 py-20 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:py-28 xl:px-12">
            <div>
              <h2 className="mb-8 text-4xl sm:text-5xl">{t("ready")}</h2>
              <button form="sign-in" className={button}>
                {t("signIn")}
              </button>
            </div>
            <dl className="rounded-lg bg-stage/85 px-6 py-2">
              {(["who", "account", "first"] as const).map((key) => (
                <div key={key} className="grid gap-x-6 gap-y-1 border-b border-line py-5 last:border-0 sm:grid-cols-[10rem_minmax(0,1fr)]">
                  <dt className="font-semibold">{t(key)}</dt>
                  <dd className="text-muted">{t(`${key}Text`)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>
      <footer className="mx-auto flex w-full max-w-[90rem] flex-wrap items-center justify-between gap-4 px-4 py-8 sm:px-6 xl:px-12">
        <Brand />
        <ThemeSwitch value={readPreference("theme", (await cookies()).get("theme")?.value)} />
      </footer>
    </div>
  );
}
