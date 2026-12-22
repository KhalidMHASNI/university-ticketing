import { useTranslations } from "next-intl";
import { signOutEverywhere } from "@/app/actions";
import { LanguageSwitcher } from "@/components/language-switcher";
import { MainNavigation } from "@/components/main-navigation";
import { Link } from "@/i18n/navigation";
import { getMe } from "@/lib/api";
import { navigation } from "@/lib/navigation";

export default async function AppLayout({ children }: LayoutProps<"/[locale]">) {
  const me = await getMe();

  return (
    <>
      <Header />
      <div className="bg-carbon">
        <div className="mx-auto max-w-6xl px-3 sm:px-6">
          {me.ok && <MainNavigation links={navigation(me.data.role)} />}
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-3 sm:px-6">
        <main id="content" tabIndex={-1} className="border border-t-0 border-line bg-white px-4 py-8 sm:px-8">
          {children}
        </main>
      </div>
    </>
  );
}

function Header() {
  const t = useTranslations();
  return (
    <header className="bg-carbon text-white">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:start-3 focus:top-3 focus:bg-white focus:p-3 focus:text-ink">
        {t("skip")}
      </a>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-3 py-2 sm:px-6">
        <Link href="/home" className="me-auto py-2 text-lg font-bold">
          {t("app.name")}
        </Link>
        <form action={signOutEverywhere}>
          <button className="flex min-h-11 cursor-pointer items-center gap-2 hover:underline">
            <svg viewBox="0 0 20 20" className="size-4 rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M8 3H3v14h5M8 10h10m-4-4 4 4-4 4" />
            </svg>
            {t("nav.signOut")}
          </button>
        </form>
        <LanguageSwitcher className="language-links" />
      </div>
    </header>
  );
}
