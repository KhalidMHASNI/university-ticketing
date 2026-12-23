import { Bell } from "@/components/notifications/bell";
import { api, type UnreadCount } from "@/lib/api";

/** Slot in the top bar. */
export function NotificationBell() {
  // Not awaited: the bell is there at once, also without JavaScript, and its count follows
  const count = api<UnreadCount>("/api/notifications/unread-count").then((result) => (result.ok ? result.data.count : 0));
  return <Bell count={count} />;
}
