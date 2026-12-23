import type { Ticket } from "./api";

export type DueState = "onTime" | "soon" | "overdue" | "paused" | "met" | "missed";

/** Where a ticket stands against its due date. The API decides what is overdue; `elapsed` goes from 0 to 1. */
export function dueState(
  { createdAt, dueAt, overdue, resolvedAt, status }: Pick<Ticket, "createdAt" | "dueAt" | "overdue" | "resolvedAt" | "status">,
  now = Date.now(),
): { state: DueState; elapsed: number } {
  const [start, end] = [Date.parse(createdAt), Date.parse(dueAt)];
  if (resolvedAt) return { state: Date.parse(resolvedAt) <= end ? "met" : "missed", elapsed: 1 };
  if (overdue) return { state: "overdue", elapsed: 1 };
  const elapsed = Math.min(Math.max((now - start) / (end - start), 0), 1);
  if (status === "WAITING") return { state: "paused", elapsed };
  return { state: elapsed > 0.75 ? "soon" : "onTime", elapsed };
}
