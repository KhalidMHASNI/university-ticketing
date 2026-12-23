const HOUR = 3_600_000;

// Swedish writes "2026-12-23 10:00", nearly what a date field wants
const clock = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Casablanca" });

/** What a clock in Morocco shows, as the value of a date and time field. */
export function toMoroccanClock(iso: string): string {
  return clock.format(new Date(iso)).replace(" ", "T");
}

/** The moment at which a clock in Morocco shows this. Null when there is no such date. */
export function fromMoroccanClock(local: string): string | null {
  const asUtc = Date.parse(`${local}Z`);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local) || Number.isNaN(asUtc)) return null;
  const utc = new Date(asUtc).toISOString();
  // JavaScript reads the 30th of February as a day in March
  if (!utc.startsWith(local)) return null;
  // Morocco is level with UTC or was one hour ahead. In an hour that came twice, this is the first one.
  const ahead = new Date(asUtc - HOUR).toISOString();
  return toMoroccanClock(ahead) === local ? ahead : utc;
}
