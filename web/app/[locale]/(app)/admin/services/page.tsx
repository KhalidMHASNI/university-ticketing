import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { FailureMessage } from "@/components/failure-message";
import { ServiceIcon } from "@/components/service-icon";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkPending } from "@/components/ui/link-pending";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Cell, Row, Table } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { adminApi } from "@/lib/admin";
import type { Service } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { inLanguage } from "@/lib/languages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("services");
  return { title: t("title") };
}

export default async function ServicesPage({ searchParams }: PageProps<"/[locale]/admin/services">) {
  const services = await adminApi<Service[]>("/api/services?all=true");
  if (!services.ok) return <FailureMessage failure={services.failure} />;

  const t = await getTranslations();
  const locale = await getLocale();
  return (
    <>
      <PageHeader
        title={t("services.title")}
        description={t("services.intro")}
        actions={
          <ButtonLink href="/admin/services/new" variant="primary" icon="plus">
            {t("services.new")}
          </ButtonLink>
        }
      />
      {(await searchParams).done === "created" && (
        <Notice tone="success" role="status" className="mb-4 animate-rise">
          {t("services.created")}
        </Notice>
      )}
      <Panel flush>
        {services.data.length === 0 ? (
          <EmptyState icon="services" title={t("services.none")} text={t("services.noneText")} />
        ) : (
          <Table
            columns={[
              { label: t("services.name") },
              { label: t("services.category"), className: "w-48" },
              { label: t("services.position"), className: "w-24" },
              { label: t("services.state"), className: "w-36" },
            ]}
          >
            {services.data.map((service) => (
              <Row key={service.id}>
                <Cell wide>
                  <div className="flex items-start gap-3">
                    <ServiceIcon icon={service.icon} />
                    <div className="min-w-0">
                      <Link href={`/admin/services/${service.id}`} className="font-semibold hover:text-accent hover:underline">
                        <bdi>{inLanguage(service, "name", locale)}</bdi>
                        <LinkPending />
                      </Link>
                      <p className="user-text text-sm text-muted">{inLanguage(service, "description", locale)}</p>
                    </div>
                  </div>
                </Cell>
                <Cell className="text-muted">{t(`categories.${service.category}`)}</Cell>
                <Cell label={t("services.position")} className="text-muted">
                  {formatNumber(service.position, locale)}
                </Cell>
                <Cell>
                  <Badge tone={service.active ? "success" : "neutral"}>{t(service.active ? "services.on" : "services.off")}</Badge>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Panel>
    </>
  );
}
