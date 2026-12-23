import type { Notification } from "@/lib/api";
import { relay } from "@/lib/relay";

export function GET() {
  return relay<Notification[]>("/api/notifications", (notifications) => notifications.slice(0, 8));
}
