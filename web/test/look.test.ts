import { expect, test } from "vitest";
import { dueState } from "@/lib/due";
import { formatRelative } from "@/lib/format";
import { initials } from "@/lib/initials";
import { isPreference, readPreference } from "@/lib/preferences";

const now = Date.parse("2026-12-10T12:00:00Z");

test("a cookie that makes no sense gives the default look", () => {
  expect(readPreference("theme", "dark")).toBe("dark");
  for (const value of [undefined, "", "collapsed", '"><script>']) expect(readPreference("theme", value)).toBe("system");
  expect(isPreference("sidebar", "collapsed")).toBe(true);
  expect(isPreference("authjs.session-token", "dark")).toBe(false);
  expect(isPreference("toString", "dark")).toBe(false);
});

test("time is told from now", () => {
  expect(formatRelative("2026-12-10T09:01:00Z", "en", now)).toBe("2 hours ago");
  expect(formatRelative("2026-12-12T12:00:00Z", "fr", now)).toBe("dans 2 jours");
  expect(formatRelative("2026-12-10T11:59:30Z", "en", now)).toBe("now");
  expect(formatRelative("2026-12-07T12:00:00Z", "ar", now)).toMatch(/3/);
});

test("where a ticket stands against its due date", () => {
  const ticket = {
    createdAt: "2026-12-10T00:00:00Z",
    dueAt: "2026-12-11T00:00:00Z",
    overdue: false,
    resolvedAt: null,
    status: "IN_PROGRESS" as const,
  };
  expect(dueState(ticket, now)).toEqual({ state: "onTime", elapsed: 0.5 });
  expect(dueState(ticket, now + 7 * 3_600_000).state).toBe("soon");
  expect(dueState({ ...ticket, overdue: true }, now).state).toBe("overdue");
  expect(dueState({ ...ticket, status: "WAITING" }, now).state).toBe("paused");
  expect(dueState({ ...ticket, resolvedAt: "2026-12-10T05:00:00Z" }, now).state).toBe("met");
  expect(dueState({ ...ticket, resolvedAt: "2026-12-12T05:00:00Z" }, now).state).toBe("missed");
});

test("two letters stand for a name, in both scripts", () => {
  expect(initials("Salma Benkirane")).toBe("S\u200cB");
  expect(initials("Fatima-Zahra El Mansouri")).toBe("F\u200cM");
  expect(initials("إيمان التازي")).toBe("إ\u200cت");
  expect(initials("imane")).toBe("I");
  expect(initials("  ")).toBe("");
});
