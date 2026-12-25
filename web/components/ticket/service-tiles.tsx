import { useTranslations } from "next-intl";
import { ServiceIcon } from "@/components/service-icon";
import { LinkPending } from "@/components/ui/link-pending";
import { Notice } from "@/components/ui/notice";
import { Link } from "@/i18n/navigation";
import type { Service } from "@/lib/api";
import { type LocalService, NO_SERVICE } from "@/lib/services";

interface ServiceTilesProps {
  services: LocalService[];
  /** The address names a service that is not, or no longer, among them */
  gone: boolean;
  /** Somebody else, for whom an agent opens the ticket */
  requesterId?: string;
}

/** The first step of a new ticket. Each tile is a link, so the choice is in the address. */
export function ServiceTiles({ services, gone, requesterId }: ServiceTilesProps) {
  const t = useTranslations("serviceChoice");
  const href = (service: string) => `/tickets/new?${new URLSearchParams({ ...(requesterId && { for: requesterId }), service })}`;
  return (
    <>
      {gone && (
        <Notice tone="warning" role="alert" title={t("goneTitle")} className="mb-6">
          {t("goneText")}
        </Notice>
      )}
      <h2 className="mb-3 text-lg">{t("question")}</h2>
      <ul className="grid gap-2 sm:gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {services.map(({ id, icon, name, description }) => (
          <Tile key={id} href={href(id)} icon={icon} name={name} description={description} />
        ))}
        <Tile href={href(NO_SERVICE)} icon="OTHER" name={t("other")} description={t("otherText")} />
      </ul>
    </>
  );
}

function Tile({ href, icon, name, description }: { href: string; icon: Service["icon"]; name: string; description: string }) {
  return (
    <li>
      <Link href={href} className="panel lift flex h-full items-center gap-3 p-2.5 sm:items-start sm:gap-4 sm:p-5">
        <ServiceIcon icon={icon} className="size-10 sm:size-12" />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          <span className="block font-semibold sm:text-lg">{name}</span> {/* On a phone eleven services have to be seen at once; the form repeats the description */}
          <span className="block text-sm text-muted max-sm:sr-only">{description}</span>
        </span>
        <LinkPending />
      </Link>
    </li>
  );
}
