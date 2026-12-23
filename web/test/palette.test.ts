import { expect, test } from "vitest";
import { fold, isShortcut, readTicketNumber } from "@/lib/palette";

test("words are found without their accents", () => {
  expect(fold("Réponses toutes prêtes")).toContain(fold("reponses"));
  expect(fold("الإعلانات")).toBe(fold("الاعلانات"));
});

test("a ticket number, in both kinds of digits", () => {
  expect(readTicketNumber(" 12 ")).toBe("12");
  expect(readTicketNumber("#12")).toBe("12");
  expect(readTicketNumber("١٢")).toBe("12");
  for (const text of ["", "0", "1.5", "12a", "../1", "9".repeat(16)]) expect(readTicketNumber(text)).toBeUndefined();
});

test("Ctrl+K, but Command+K on a Mac, on any keyboard", () => {
  const press = (keys: object) => ({ key: "k", code: "KeyK", ctrlKey: false, metaKey: false, altKey: false, ...keys });
  expect(isShortcut(press({ ctrlKey: true }), "k", false)).toBe(true);
  expect(isShortcut(press({ ctrlKey: true, key: "ن" }), "k", false)).toBe(true);
  // A layout with another letter there
  expect(isShortcut(press({ ctrlKey: true, key: "t" }), "k", false)).toBe(false);
  expect(isShortcut(press({ ctrlKey: true }), "k", true)).toBe(false);
  expect(isShortcut(press({ metaKey: true }), "k", true)).toBe(true);
  expect(isShortcut(press({}), "k", false)).toBe(false);
  // AltGr
  expect(isShortcut(press({ ctrlKey: true, altKey: true }), "k", false)).toBe(false);
});
