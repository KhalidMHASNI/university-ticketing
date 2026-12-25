import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { FailureMessage } from "@/components/failure-message";
import { Badge } from "@/components/ui/badge";
import { LinkPending } from "@/components/ui/link-pending";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Cell, Row, Table } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { adminApi } from "@/lib/admin";
import type { Load } from "@/lib/api";
import { formatNumber } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("workload"))("title") };
}

export default async function WorkloadPage() {
  const loads = await adminApi<Load[]>("/api/workload");
  if (!loads.ok) return <FailureMessage failure={loads.failure} />;

  const t = await getTranslations("workload");
  const locale = await getLocale();
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <Panel flush>
        <Table
          columns={[
            { label: t("person") },
            { label: t("open"), className: "w-32" },
            { label: t("waiting"), className: "w-40" },
            { label: t("late"), className: "w-32" },
          ]}
        >
          {loads.data.map(({ person, agent, open, waiting, late }) => (
            <Row key={person?.id ?? "none"}>
              <Cell wide>
                <span className="flex flex-wrap items-center gap-2">
                  {open + waiting > 0 ? (
                    <Link href={`/admin/workload/${person?.id ?? "none"}`} className="link font-semibold">
                      <bdi>{person?.name ?? t("nobody")}</bdi>
                      <LinkPending />
                    </Link>
                  ) : (
                    <bdi className="font-semibold">{person?.name ?? t("nobody")}</bdi>
                  )}
                  {person && !agent && <Badge tone="warning">{t("former")}</Badge>}
                </span>
              </Cell>
              <Cell label={t("open")}>{formatNumber(open, locale)}</Cell>
              <Cell label={t("waiting")}>{formatNumber(waiting, locale)}</Cell>
              <Cell label={t("late")} className={late > 0 ? "font-semibold text-danger" : ""}>
                {formatNumber(late, locale)}
              </Cell>
            </Row>
          ))}
        </Table>
      </Panel>
    </>
  );
}
