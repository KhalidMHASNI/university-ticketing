import { expect, test } from "vitest";
import type { HistoryEntry, Message, Person } from "@/lib/api";
import { journey, timeline } from "@/lib/conversation";

const [salma, imane]: Person[] = ["salma", "imane"].map((id) => ({ id, name: id })) as [Person, Person];
const day = (n: number) => `2026-08-0${n}T10:00:00Z`;
const message = (id: number, author: Person, n: number, internal = false): Message => ({ id, author, fromStaff: internal, body: "x", points: [], internal, createdAt: day(n) });
const entry = (id: number, actor: Person, type: HistoryEntry["type"], from: string | null, to: string | null, n: number): HistoryEntry => ({ id, actor, type, from, to, at: day(n) });

test("events stand between the messages, and after a message of the same moment", () => {
  const [first, reply] = [message(1, salma, 1), message(2, salma, 4)];
  const taken = entry(1, imane, "ASSIGNEE", null, "imane", 2);
  // Another precision of the same time format
  const waiting = { ...entry(2, imane, "STATUS", "IN_PROGRESS", "WAITING", 3), at: "2026-08-03T10:00:00.5Z" };
  const back = entry(3, salma, "STATUS", "WAITING", "IN_PROGRESS", 4);
  expect(timeline([first, reply], [taken, waiting, back])).toEqual([first, [taken, waiting], reply, [back]]);
});

test("a reopened ticket is back at the second station, a waiting one stands there", () => {
  const history = [
    entry(1, imane, "STATUS", "NEW", "IN_PROGRESS", 2),
    entry(2, imane, "STATUS", "IN_PROGRESS", "RESOLVED", 3),
    entry(3, salma, "STATUS", "RESOLVED", "IN_PROGRESS", 4),
  ];
  const line = journey({ status: "IN_PROGRESS", createdAt: day(1), history });
  expect(line.map(({ state, at }) => [state, at])).toEqual([["done", day(1)], ["current", day(4)], ["ahead", undefined], ["ahead", undefined]]);
  expect(journey({ status: "WAITING", createdAt: day(1), history })[1]).toMatchObject({ status: "WAITING", state: "current" });
});
