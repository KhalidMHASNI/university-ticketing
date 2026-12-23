import type { Announcement } from "./api";

type Period = Pick<Announcement, "startsAt" | "endsAt">;

/** In the order in which an administrator looks for them. */
export const announcementStates = ["shown", "planned", "ended"] as const;

export type AnnouncementState = (typeof announcementStates)[number];

export function announcementState({ startsAt, endsAt }: Period, now = Date.now()): AnnouncementState {
  if (now < Date.parse(startsAt)) return "planned";
  return endsAt && now >= Date.parse(endsAt) ? "ended" : "shown";
}
