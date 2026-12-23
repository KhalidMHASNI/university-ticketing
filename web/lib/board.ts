import type { Status, Ticket } from "./api";

/** What the API lets agents do, see setTicketStatus in docs/openapi.yaml: a list of tickets does not say it per ticket. */
export const staffMoves: Record<Status, Status[]> = {
  NEW: ["IN_PROGRESS"],
  IN_PROGRESS: ["WAITING", "RESOLVED"],
  WAITING: ["IN_PROGRESS"],
  RESOLVED: ["IN_PROGRESS", "CLOSED"],
  CLOSED: [],
};

/** `moving` until the API has answered */
export type Card = Ticket & { moving?: boolean };

export interface Column {
  status: Status;
  cards: Card[];
  /** In the API, of which `cards` are the first ones */
  total: number;
}

export interface Move {
  number: number;
  to: Status;
}

/** The board as it will be if the API agrees. Also called again on a newer board, which may already have the move. */
export function applyMove(columns: Column[], { number, to }: Move): Column[] {
  const from = columns.find(({ cards }) => cards.some((card) => card.number === number));
  if (!from || from.status === to) return columns;
  const card = from.cards.find((candidate) => candidate.number === number)!;
  return columns.map((column) => {
    if (column === from) return { ...column, cards: column.cards.filter((other) => other !== card), total: column.total - 1 };
    if (column.status === to) return { ...column, cards: [{ ...card, status: to, moving: true }, ...column.cards], total: column.total + 1 };
    return column;
  });
}
