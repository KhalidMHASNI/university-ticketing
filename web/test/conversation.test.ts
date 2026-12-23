import { expect, test } from "vitest";
import type { HistoryEntry, Message, Person } from "@/lib/api";
import { journey, sides, timeline } from "@/lib/conversation";

const [salma, imane, karim, colleague]: Person[] = ["salma", "imane", "karim", "colleague"].map((id) => ({ id, name: id })) as [Person, Person, Person, Person];
const day = (n: number) => `2026-08-0${n}T10:00:00Z`;
const message = (id: number, author: Person, n: number, internal = false): Message => ({ id, author, body: "x", internal, createdAt: day(n) });
const entry = (id: number, actor: Person, type: HistoryEntry["type"], from: string | null, to: string | null, n: number): HistoryEntry => ({ id, actor, type, from, to, at: day(n) });

test("events stand between the messages, and after a message of the same moment", () => {
  const [first, reply] = [message(1, salma, 1), message(2, salma, 4)];
  const taken = entry(1, imane, "ASSIGNEE", null, "imane", 2);
  // Another precision of the same time format
  const waiting = { ...entry(2, imane, "STATUS", "IN_PROGRESS", "WAITING", 3), at: "2026-08-03T10:00:00.5Z" };
  const back = entry(3, salma, "STATUS", "WAITING", "IN_PROGRESS", 4);
  expect(timeline([first, reply], [taken, waiting, back])).toEqual([first, [taken, waiting], reply, [back]]);
});

test("the unit is recognised by what only it can do", () => {
  const ticket = {
    requester: salma,
    assignee: null,
    messages: [message(1, colleague, 2)],
    history: [
      entry(1, salma, "CREATED", null, null, 1),
      entry(2, imane, "STATUS", "NEW", "IN_PROGRESS", 2),
      entry(3, colleague, "STATUS", "RESOLVED", "IN_PROGRESS", 3),
    ],
  };
  const names = (sideOf: ReturnType<typeof sides>) => [salma, imane, karim, colleague].map(sideOf);
  expect(names(sides(ticket, []))).toEqual(["requester", "unit", undefined, undefined]);
  expect(names(sides(ticket, [karim]))).toEqual(["requester", "unit", "unit", undefined]);
  expect(names(sides({ ...ticket, assignee: karim }, []))).toEqual(["requester", "unit", "unit", undefined]);
  expect(names(sides({ ...ticket, messages: [message(1, karim, 2, true)] }, []))).toEqual(["requester", "unit", "unit", undefined]);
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
