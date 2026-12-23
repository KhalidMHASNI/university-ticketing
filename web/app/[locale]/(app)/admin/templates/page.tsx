import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Outcome } from "@/components/admin/outcome";
import { FailureMessage } from "@/components/failure-message";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkPending } from "@/components/ui/link-pending";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Cell, Row, Table } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { adminApi } from "@/lib/admin";
import type { Template } from "@/lib/api";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("templates");
  return { title: t("title") };
}

export default async function TemplatesPage({ searchParams }: PageProps<"/[locale]/admin/templates">) {
  const templates = await adminApi<Template[]>("/api/templates");
  if (!templates.ok) return <FailureMessage failure={templates.failure} />;

  const t = await getTranslations("templates");
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("intro")}
        actions={
          <ButtonLink href="/admin/templates/new" variant="primary" icon="plus">
            {t("new")}
          </ButtonLink>
        }
      />
      <Outcome kind="templates" done={(await searchParams).done} />
      <Panel flush>
        {templates.data.length === 0 ? (
          <EmptyState icon="reply" title={t("none")} text={t("noneText")} />
        ) : (
          <Table columns={[{ label: t("name"), className: "w-1/3" }, { label: t("text") }]}>
            {templates.data.map(({ id, title, body }) => (
              <Row key={id}>
                <Cell wide>
                  <Link href={`/admin/templates/${id}`} className="font-semibold hover:text-accent hover:underline">
                    <bdi>{title}</bdi>
                    <LinkPending />
                  </Link>
                </Cell>
                <Cell wide className="text-sm text-muted">
                  <p dir="auto" className="line-clamp-2">
                    {body}
                  </p>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Panel>
    </>
  );
}
