/** Without accents, Arabic vowel signs and capitals, which people leave out when they search, and with the apostrophe of the keyboard. */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").replaceAll("’", "'").toLowerCase();
}

/** Every word has to be there, in any order. The text is folded already, as it does not change while somebody types. */
export function matches(foldedText: string, query: string): boolean {
  return fold(query)
    .split(/\s+/)
    .every((word) => foldedText.includes(word));
}
