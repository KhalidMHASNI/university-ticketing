import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FailureMessage } from "@/components/failure-message";
import { NotificationList } from "@/components/notifications/notification-list";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { api, type Notification } from "@/lib/api";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notifications");
  return { title: t("title") };
}

export default async function NotificationsPage() {
  const notifications = await api<Notification[]>("/api/notifications");
  if (!notifications.ok) return <FailureMessage failure={notifications.failure} />;

  const t = await getTranslations("notifications");
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("title")} description={t("intro")} />
      {notifications.data.length === 0 ? (
        <Panel>
          <EmptyState icon="bell" title={t("none")} text={t("noneText")} />
        </Panel>
      ) : (
        <NotificationList notifications={notifications.data} />
      )}
    </div>
  );
}
