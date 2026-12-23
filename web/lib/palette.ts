import type { Ticket } from "./api";
import { isTicketNumber } from "./form";

export type TicketHit = Pick<Ticket, "number" | "subject" | "status">;

/** So that "reglages" finds "Réglages", and "الاعلانات" finds "الإعلانات". */
export function fold(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").trim().toLowerCase();
}

/** "12", "#12" or "١٢" */
export function readTicketNumber(text: string): string | undefined {
  const digits = text.trim().replace(/^#\s*/, "").replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660));
  return isTicketNumber(digits) ? digits : undefined;
}

interface Keys {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

/** Ctrl, or Command on a Mac, where Ctrl+K belongs to text fields: it deletes the rest of the line. */
export function isShortcut(event: Keys, letter: "k" | "/", mac: boolean): boolean {
  if (event.altKey || event.ctrlKey === mac || event.metaKey !== mac) return false;
  // On an Arabic keyboard the key gives an Arabic letter: then its place counts
  const latin = /^[\x20-\x7e]$/.test(event.key);
  return latin ? event.key.toLowerCase() === letter : event.code === { k: "KeyK", "/": "Slash" }[letter];
}
