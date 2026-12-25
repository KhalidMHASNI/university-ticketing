import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { Icon } from "./icon";

interface PageHeaderProps {
  /** Text a user wrote goes in a <bdi> */
  title: ReactNode;
  /** One sentence, or a line of badges and figures */
  description?: ReactNode;
  /** The pages above this one, outermost first. The page itself is the title. */
  trail?: { href: string; label: string }[];
  /** Buttons: at most one primary */
  actions?: ReactNode;
}

/** The first thing in every page: it holds the only <h1>. */
export function PageHeader({ title, description, trail, actions }: PageHeaderProps) {
  const t = useTranslations("ui");
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        {trail && (
          <nav aria-label={t("trail")} className="mb-1.5">
            <ol className="flex flex-wrap items-center gap-1 text-sm text-muted">
              {trail.map(({ href, label }) => (
                <li key={href} className="flex items-center gap-1">
                  <Link href={href} className="rounded-xs py-0.5 transition-colors hover:text-accent hover:underline">
                    {label}
                  </Link>
                  <Icon name="next" className="size-3.5" />
                </li>
              ))}
            </ol>
          </nav>
        )}
        <h1 className="text-2xl [overflow-wrap:anywhere] sm:text-3xl">{title}</h1>
        {description && <div className="mt-1.5 max-w-[75ch] text-muted">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
