import type { Announcement } from "./api";

type Period = Pick<Announcement, "startsAt" | "endsAt">;

export function announcementState({ startsAt, endsAt }: Period, now = Date.now()): "planned" | "shown" | "ended" {
  if (now < Date.parse(startsAt)) return "planned";
  return endsAt && now >= Date.parse(endsAt) ? "ended" : "shown";
}
