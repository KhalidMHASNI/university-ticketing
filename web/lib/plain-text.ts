export type Block =
  | { type: "heading" | "paragraph"; text: string }
  | { type: "list"; ordered: boolean; start: number; items: string[] };

const ITEM = /^\s*(?:[-*•]|(\d{1,3})[.)])\s+(.*\S)/;
const HEADING_LENGTH = 80;

/**
 * Finds the structure in a text that somebody typed. An empty line separates blocks; lines that begin with "-" or "1."
 * are a list; a short line alone, without a full stop and with something under it, is a heading.
 */
export function parseText(text: string): Block[] {
  const blocks: Block[] = [];
  for (const part of text.trim().split(/\n\s*\n/)) {
    const lines = part.split("\n");
    let previous: Block | undefined;
    for (const line of lines) {
      const item = ITEM.exec(line);
      if (item) {
        const [, number, content = ""] = item;
        const ordered = number !== undefined;
        if (previous?.type === "list" && previous.ordered === ordered) previous.items.push(content);
        else blocks.push((previous = { type: "list", ordered, start: Number(number ?? 1), items: [content] }));
      } else if (previous?.type === "paragraph") previous.text += `\n${line}`;
      else if (line.trim()) {
        const heading = lines.length === 1 && line.length <= HEADING_LENGTH && !/[.!?؟:;؛,،…]\s*$/.test(line);
        blocks.push((previous = { type: heading ? "heading" : "paragraph", text: line }));
      }
    }
  }
  const last = blocks.at(-1);
  if (last?.type === "heading") last.type = "paragraph";
  return blocks;
}
