import { beforeEach, expect, test, vi } from "vitest";
import { moveCard } from "@/app/[locale]/(app)/board/actions";
import { applyMove, type Column, staffMoves } from "@/lib/board";
import { emptyForm } from "@/lib/form";
import type { Ticket } from "@/lib/api";

const { api, refresh } = vi.hoisted(() => ({ api: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("next/cache", () => ({ refresh }));

beforeEach(() => vi.resetAllMocks());

const ticket = (number: number, status: Ticket["status"]) => ({ number, status, version: 3 }) as Ticket;
const columns: Column[] = [
  { status: "NEW", cards: [ticket(1, "NEW"), ticket(2, "NEW")], total: 40 },
  { status: "IN_PROGRESS", cards: [ticket(3, "IN_PROGRESS")], total: 1 },
];
const numbers = (board: Column[]) => board.map(({ cards, total }) => [cards.map(({ number }) => number), total]);

test("a card goes to the top of its new column, and the counts follow", () => {
  const board = applyMove(columns, { number: 2, to: "IN_PROGRESS" });
  expect(numbers(board)).toEqual([[[1], 39], [[2, 3], 2]]);
  expect(board[1]!.cards[0]).toMatchObject({ status: "IN_PROGRESS", version: 3, moving: true });
  expect(numbers(columns)).toEqual([[[1, 2], 40], [[3], 1]]);
});

test("a move that the board already has, or of a card that left it, changes nothing", () => {
  expect(applyMove(columns, { number: 3, to: "IN_PROGRESS" })).toBe(columns);
  expect(applyMove(columns, { number: 9, to: "IN_PROGRESS" })).toBe(columns);
});

test("a closed ticket goes nowhere, and only a resolved one can be closed", () => {
  expect(staffMoves.CLOSED).toEqual([]);
  expect(Object.entries(staffMoves).filter(([, to]) => to.includes("CLOSED")).map(([from]) => from)).toEqual(["RESOLVED"]);
});

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries({ number: "7", status: "RESOLVED", version: "0", ...fields })) data.set(name, value);
  return data;
}

test("a move says which version it saw, and a conflict shows the board as it is now", async () => {
  api.mockResolvedValue({ ok: false, failure: "conflict" });
  expect(await moveCard(emptyForm, form({}))).toMatchObject({ failure: "conflict", values: { number: "7", status: "RESOLVED" } });
  expect(api).toHaveBeenCalledWith("/api/tickets/7/status", { method: "PUT", body: { status: "RESOLVED", version: 0 } });
  expect(refresh).toHaveBeenCalledTimes(1);
});

test("nothing that fails the checks reaches the API", async () => {
  for (const [name, value] of [["number", "7/../8"], ["status", "x"], ["version", ""], ["version", "null"]] as const) {
    expect(await moveCard(emptyForm, form({ [name]: value }))).toMatchObject({ failure: "invalid" });
  }
  expect(api).not.toHaveBeenCalled();
});
