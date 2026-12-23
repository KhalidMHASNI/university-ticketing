import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Outcome } from "@/components/admin/outcome";
import { Period } from "@/components/admin/period";
import { FailureMessage } from "@/components/failure-message";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkPending } from "@/components/ui/link-pending";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Cell, Row, Table } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { adminApi } from "@/lib/admin";
import { announcementState, announcementStates } from "@/lib/announcements";
import type { Announcement } from "@/lib/api";
import { inLanguage } from "@/lib/languages";

const stateTones = { shown: "success", planned: "info", ended: "neutral" } as const;
const levelTones = { INFO: "info", WARNING: "warning", OUTAGE: "danger" } as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("announcements");
  return { title: t("title") };
}

export default async function AnnouncementsPage({ searchParams }: PageProps<"/[locale]/admin/announcements">) {
  const announcements = await adminApi<Announcement[]>("/api/announcements?all=true");
  if (!announcements.ok) return <FailureMessage failure={announcements.failure} />;

  const t = await getTranslations("announcements");
  const locale = await getLocale();
  const rows = announcements.data
    .map((announcement) => ({ ...announcement, state: announcementState(announcement) }))
    .sort(
      (a, b) =>
        announcementStates.indexOf(a.state) - announcementStates.indexOf(b.state) ||
        Date.parse(b.startsAt) - Date.parse(a.startsAt),
    );
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("intro")}
        actions={
          <ButtonLink href="/admin/announcements/new" variant="primary" icon="plus">
            {t("new")}
          </ButtonLink>
        }
      />
      <Outcome kind="announcements" done={(await searchParams).done} />
      <Panel flush>
        {rows.length === 0 ? (
          <EmptyState icon="megaphone" title={t("none")} text={t("noneText")} />
        ) : (
          <Table
            columns={[
              { label: t("text") },
              { label: t("level"), className: "w-40" },
              { label: t("state"), className: "w-36" },
              { label: t("period"), className: "w-72" },
            ]}
          >
            {rows.map(({ state, ...announcement }) => (
              <Row key={announcement.id}>
                <Cell wide>
                  <Link
                    href={`/admin/announcements/${announcement.id}`}
                    className="line-clamp-2 font-semibold hover:text-accent hover:underline"
                  >
                    <bdi>{inLanguage(announcement, "text", locale)}</bdi>
                    <LinkPending />
                  </Link>
                </Cell>
                <Cell>
                  <Badge tone={levelTones[announcement.level]}>{t(`levels.${announcement.level}`)}</Badge>
                </Cell>
                <Cell>
                  <Badge tone={stateTones[state]}>{t(`states.${state}`)}</Badge>
                </Cell>
                <Cell wide className="text-sm text-muted">
                  <Period {...announcement} />
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Panel>
    </>
  );
}
