/** A text on its way into another one: with an empty line on each side where there is something. */
export function spaced(before: string, text: string, after: string): string {
  const start = before.trim() === "" ? "" : "\n".repeat(2 - (/\n{0,2}$/.exec(before)?.[0].length ?? 0));
  const end = after.trim() === "" ? "" : "\n".repeat(2 - (/^\n{0,2}/.exec(after)?.[0].length ?? 0));
  return start + text + end;
}
