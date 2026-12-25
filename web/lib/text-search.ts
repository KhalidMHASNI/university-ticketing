/**
 * Without what people leave out or type differently when they search: accents, Arabic vowel signs, capitals, the
 * hyphen of "Wi-Fi", the apostrophe of books, ة or ه, ى or ي. The API folds the tickets the same way, see V17.
 */
export function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\p{M}\u2010\u2011\u0640-]/gu, "")
    .replaceAll("’", "'")
    .replaceAll("ة", "ه")
    .replaceAll("ى", "ي")
    .toLowerCase();
}

/** Every word has to be there, in any order. The text is folded already, as it does not change while somebody types. */
export function matches(foldedText: string, query: string): boolean {
  return fold(query)
    .split(/\s+/)
    .every((word) => foldedText.includes(word));
}

/** Folded. What a sentence about a problem is made of, whatever the problem. */
const EMPTY_WORDS = new Set(
  (
    "au aux avec ce cette dans de des du elle en est et il ils je la le les ma mes mon ne nous on ou par pas plus pour que qui sa se ses " +
    "son sur un une vous comment probleme marche marchent fonctionne fonctionnent bonjour " +
    "a an and are does doesn't don't for from how in is isn't it my not of on or our the to with work works working problem hello " +
    "في من علي الي عن مع هذا هذه لا لم ما هل كيف او ان لدي مشكل مشكله يعمل تعمل يشتغل تشتغل"
  ).split(" "),
);

/** "l'imprimante" and "الطابعة" lose their article. "طابعتي" is "my printer", and its ت is the ة of "طابعة". */
const stem = (word: string) =>
  word
    .replace(/^'+|'+$/g, "")
    .replace(/^(?:[cdjlmnst]|qu)'(?=.{2})/, "")
    .replace(/^ال(?=.{3})/, "")
    .replace(/(?<=.{3})تي$/, "ه");

/** The words of a question that say what it is about; all of them if none does. */
export function keywords(text: string): string[] {
  const words = [...new Set(fold(text).split(/[^\p{L}\p{N}']+/u).map(stem))].filter(Boolean);
  const telling = words.filter((word) => word.length > 1 && !EMPTY_WORDS.has(word));
  return telling.length > 0 ? telling : words;
}
