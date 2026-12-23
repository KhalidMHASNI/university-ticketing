/** Two letters for a name. In Arabic without the article, and kept from joining into something that is not a letter. */
export function initials(name: string): string {
  const words = name
    .split(/[\s-]+/)
    .map((word) => word.replace(/^ال(?=\p{L}{2})/u, "").match(/\p{L}/u)?.[0])
    .filter((letter) => letter !== undefined);
  const letters = words.length > 1 ? [words[0], words.at(-1)] : words;
  return letters.join("\u200c").toLocaleUpperCase("fr");
}
