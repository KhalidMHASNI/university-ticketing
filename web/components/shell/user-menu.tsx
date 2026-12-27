import { useLocale, useTranslations } from "next-intl";
import { SignOutForm } from "@/components/drafts";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Avatar } from "@/components/ui/avatar";
import { Icon } from "@/components/ui/icon";
import { LinkPending } from "@/components/ui/link-pending";
import { Menu } from "@/components/ui/menu";
import { Link } from "@/i18n/navigation";
import type { User } from "@/lib/api";
import { entityName } from "@/lib/entity-name";
import { assistantLink } from "@/lib/navigation";
import type { Theme } from "@/lib/preferences";
import { ThemeSwitch } from "./preferences";

/** Without a user, when the API does not answer, one can still sign out and change the language. */
export function UserMenu({ user, theme, hasAssistant }: { user?: User; theme: Theme; hasAssistant: boolean }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <Menu
      label={t("ui.account")}
      className="button-quiet px-1.5"
      menuClassName="w-76 max-w-[calc(100vw-1rem)]"
      button={
        <>
          {user ? <Avatar name={user.name} /> : <Icon name="user" className="size-5" />}
          {user && <bdi className="max-w-40 truncate text-ink max-xl:hidden">{user.name}</bdi>}
          <Icon name="down" className="size-4 max-sm:hidden" />
        </>
      }
    >
      {user && (
        <div className="flex items-center gap-3 px-2.5 pt-2 pb-3">
          <Avatar name={user.name} className="size-10 text-base" />
          <div className="min-w-0 text-sm">
            <p className="truncate text-base font-semibold">
              <bdi>{user.name}</bdi>
            </p>
            <p className="text-muted">{t(`roles.${user.role}.name`)}</p>
            {user.entity && <p className="break-words text-muted">{entityName(user.entity, locale)}</p>}
          </div>
        </div>
      )}
      <div className="grid gap-3 border-y border-line px-2.5 py-3">
        <div>
          <p aria-hidden="true" className="mb-1 text-sm text-muted">
            {t("ui.theme.label")}
          </p>
          <ThemeSwitch value={theme} />
        </div>
        <div>
          <p aria-hidden="true" className="mb-1 text-sm text-muted">
            {t("languages")}
          </p>
          <LanguageSwitcher />
        </div>
      </div>
      {hasAssistant && (
        <Link href={assistantLink.href} className="menu-item mt-1.5">
          <Icon name="assistant" />
          {t("nav.assistant")}
          <LinkPending />
        </Link>
      )}
      <SignOutForm className={hasAssistant ? "" : "mt-1.5"}>
        <button className="menu-item">
          <Icon name="signOut" />
          {t("nav.signOut")}
        </button>
      </SignOutForm>
    </Menu>
  );
}
