import { parseText } from "@/lib/plain-text";

/** The plain text of an article with its headings, paragraphs and lists. React escapes it: nothing in it is ever HTML. */
export function ArticleBody({ text, level = 2 }: { text: string; level?: 2 | 3 }) {
  const Heading = `h${level}` as const;
  return (
    <div className="grid max-w-[70ch] gap-3">
      {parseText(text).map((block, index) => {
        if (block.type === "heading") {
          return (
            <Heading key={index} className="user-text mt-3 text-lg first:mt-0">
              {block.text}
            </Heading>
          );
        }
        if (block.type === "paragraph") {
          return (
            <p key={index} className="user-text">
              {block.text}
            </p>
          );
        }
        const List = block.ordered ? "ol" : "ul";
        return (
          <List
            key={index}
            start={block.ordered ? block.start : undefined}
            className={`grid gap-1.5 ps-6 marker:text-muted ${block.ordered ? "list-decimal" : "list-disc"}`}
          >
            {block.items.map((item, position) => (
              <li key={position} className="ps-1 [overflow-wrap:anywhere]">
                {item}
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}
