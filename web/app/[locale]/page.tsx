import { getLocale, getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { signInWithKeycloak } from "@/app/actions";
import { Sheet } from "@/components/sheet";
import { redirect } from "@/i18n/navigation";
import { readTokens } from "@/lib/tokens";

export default async function LandingPage({ searchParams }: PageProps<"/[locale]">) {
  if (await readTokens(await headers())) redirect({ href: "/home", locale: await getLocale() });
  const t = await getTranslations("landing");
  const { error } = await searchParams;

  return (
    <Sheet>
      <h1 className="max-w-[24ch] text-4xl leading-tight font-bold text-balance text-carbon sm:text-5xl">
        {t("title")}
      </h1>
      <p className="mt-5 max-w-[52ch] text-lg">{t("intro")}</p>
      {error && (
        <p role="alert" className="mt-6 border-s-4 border-danger ps-3 text-danger">
          {t("failed")}
        </p>
      )}
      <form action={signInWithKeycloak} className="mt-8">
        <button className="button text-lg">{t("signIn")}</button>
      </form>
      <dl className="fields mt-12 md:grid-cols-3">
        {(["who", "account", "first"] as const).map((key) => (
          <div key={key}>
            <dt>{t(key)}</dt>
            <dd className="mt-1">{t(`${key}Text`)}</dd>
          </div>
        ))}
      </dl>
    </Sheet>
  );
}
