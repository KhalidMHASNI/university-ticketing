import { useTranslations } from "next-intl";
import { cookies } from "next/headers";
import { BottomNavigation, MainNavigation } from "@/components/main-navigation";
import { Announcements } from "@/components/shell/announcements";
import { Brand } from "@/components/shell/brand";
import { CommandPalette } from "@/components/shell/command-palette";
import { NotificationBell } from "@/components/shell/notification-bell";
import { SidebarToggle } from "@/components/shell/preferences";
import { UserMenu } from "@/components/shell/user-menu";
import { Icon } from "@/components/ui/icon";
import { Popover } from "@/components/ui/menu";
import { PageSkeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { type Announcement, api, getMe, type User } from "@/lib/api";
import { navigation } from "@/lib/navigation";
import { readPreference, type Theme } from "@/lib/preferences";

export default async function AppLayout({ children }: LayoutProps<"/[locale]">) {
  const [me, announcements, jar] = await Promise.all([getMe(), api<Announcement[]>("/api/announcements"), cookies()]);
  return (
    <Shell user={me.ok ? me.data : undefined} theme={readPreference("theme", jar.get("theme")?.value)}>
      {/* An extra: when it cannot be had, the page does without */}
      {announcements.ok && <Announcements announcements={announcements.data} />}
      {children}
    </Shell>
  );
}

function Shell({ user, theme, children }: { user?: User; theme: Theme; children: React.ReactNode }) {
  const t = useTranslations();
  const links = user ? navigation(user.role) : [];
  return (
    <div className="lg:flex">
      <a href="#content" className="button sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-40 focus:px-4 focus:py-2">
        {t("skip")}
      </a>

      <aside className="console sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-4 overflow-y-auto px-3 py-3 transition-[width] duration-200 lg:flex collapsed:w-16">
        <div className="carved pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-line" aria-hidden="true" />
        <Link href="/home" className="flex h-10 items-center rounded-md px-1.5" title={t("app.name")}>
          <Brand className="collapsed:[&>span]:sr-only" />
        </Link>
        <div className="relative grow">{links.length > 0 && <MainNavigation links={links} />}</div>
        <div className="relative">
          <SidebarToggle />
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 grow flex-col">
        <header className="sticky top-0 z-20 border-b border-line bg-canvas">
          <div className="mx-auto flex h-14 w-full max-w-[100rem] items-center gap-2 px-4 sm:px-6 lg:px-8">
            <Link href="/home" className="me-auto min-w-0 rounded-md lg:hidden">
              <Brand />
            </Link>
            <div className="lg:me-auto">
              <CommandPalette links={links} />
            </div>
            {user && <NotificationBell />}
            <UserMenu user={user} theme={theme} />
          </div>
          <div className="loading-line absolute inset-x-0 -bottom-px h-0.5 overflow-hidden">
            <div className="h-full w-1/4 animate-sweep rounded-full bg-accent rtl:[animation-direction:reverse]" />
          </div>
        </header>

        <main id="content" tabIndex={-1} className="mx-auto w-full max-w-[100rem] grow px-4 pt-6 pb-28 outline-none sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">
          {children}
          <div className="loading-page">
            <PageSkeleton />
          </div>
        </main>
      </div>

      {links.length > 0 && (
        <>
          <BottomNavigation links={links}>
            <button type="button" popoverTarget="menu" className="bottom-link">
              <Icon name="menu" className="size-5" />
              {t("nav.menu")}
            </button>
          </BottomNavigation>
          <Popover id="menu" className="console drawer shadow-overlay lg:hidden">
            <div className="flex min-h-full flex-col gap-4 p-3">
              <div className="flex items-center justify-between ps-1.5">
                <Brand />
                <button type="button" popoverTarget="menu" popoverTargetAction="hide" title={t("ui.close")} className="button-quiet aspect-square px-0">
                  <Icon name="close" />
                  <span className="sr-only">{t("ui.close")}</span>
                </button>
              </div>
              <MainNavigation links={links} />
            </div>
          </Popover>
        </>
      )}
    </div>
  );
}
