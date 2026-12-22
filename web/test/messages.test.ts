import { expect, test } from "vitest";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";

/** One line per message: its key, then the placeholders it uses. */
function shape(messages: object, prefix = ""): string[] {
  return Object.entries(messages)
    .flatMap(([key, value]) =>
      typeof value === "string"
        ? [`${prefix}${key} ${(value.match(/\{\w+/g) ?? []).sort().join(" ")}`]
        : shape(value, `${prefix}${key}.`),
    )
    .sort();
}

test("the three languages have the same keys and placeholders", () => {
  expect(shape(fr)).toContain("home.greeting {name");
  expect(shape(ar)).toEqual(shape(fr));
  expect(shape(en)).toEqual(shape(fr));
});
