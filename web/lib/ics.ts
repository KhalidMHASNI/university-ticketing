/** A comma, a semicolon and a backslash mean something in this format, and a line break ends the line. */
const escape = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** No line may be longer than 75 bytes; one that starts with a space goes on with the line before. */
function fold(line: string): string {
  const lines = [""];
  for (const character of line) {
    if (Buffer.byteLength(lines.at(-1)! + character) > 75) lines.push(" ");
    lines[lines.length - 1] += character;
  }
  return lines.join("\r\n");
}

interface AllDayEvent {
  /** Stays the same, so that a second download replaces the first one */
  uid: string;
  /** Goes up with every change */
  sequence: number;
  /** As "2026-12-23" */
  day: string;
  summary: string;
  url: string;
}

/** One whole day for a calendar program (RFC 5545), which does not show its owner as busy. */
export function allDayEvent({ uid, sequence, day, summary, url }: AllDayEvent, now = new Date()): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ticketing//web//EN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `SEQUENCE:${sequence}`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART;VALUE=DATE:${day.replaceAll("-", "")}`,
    `SUMMARY:${escape(summary)}`,
    // Many programs show the text and not the address
    `DESCRIPTION:${escape(url)}`,
    `URL:${url}`,
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map((line) => `${fold(line)}\r\n`).join("");
}
