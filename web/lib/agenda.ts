import type { Calendar, Ticket } from "./api";
import { type CalendarDay, yearDays } from "./calendar";
import { AGENDA_DAYS } from "./ticket-query";

export interface AgendaDay extends CalendarDay {
  tickets: Ticket[];
}

export interface AgendaWeek {
  /** The first and the last day that are shown of it */
  from: string;
  to: string;
  periods: Calendar["periods"];
  /** Only days that have something to say: a ticket, or that they are off */
  days: AgendaDay[];
}

/** The weeks from today on, each from Monday to Sunday, with the tickets on the day for which they are needed. */
export function agendaWeeks(calendar: Calendar, tickets: Ticket[], today: string): AgendaWeek[] {
  const year = Number(today.slice(0, 4));
  const next = [year, year + 1].flatMap((year) => yearDays(calendar, year)).filter(({ date }) => date >= today);
  const weeks: CalendarDay[][] = [];
  for (const day of next.slice(0, AGENDA_DAYS)) {
    const isMonday = new Date(day.date).getUTCDay() === 1;
    if (isMonday || weeks.length === 0) weeks.push([]);
    weeks.at(-1)!.push(day);
  }
  return weeks.map((week) => {
    const from = week[0]!.date;
    const to = week.at(-1)!.date;
    return {
      from,
      to,
      periods: calendar.periods.filter(({ startsOn, endsOn }) => startsOn <= to && endsOn >= from),
      days: week
        .map((day) => ({ ...day, tickets: tickets.filter(({ neededOn }) => neededOn === day.date) }))
        .filter(({ state, tickets }) => state === "off" || tickets.length > 0),
    };
  });
}
