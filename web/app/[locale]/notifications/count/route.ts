import type { UnreadCount } from "@/lib/api";
import { relay } from "@/lib/relay";

export function GET() {
  return relay<UnreadCount>("/api/notifications/unread-count", ({ count }) => ({ count }));
}
