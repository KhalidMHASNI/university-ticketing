import { createTranslator } from "next-intl";
import { describe, expect, test } from "vitest";
import * as contract from "@/lib/api-schema";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";

function flatten(messages: object, prefix = ""): [string, string][] {
  return Object.entries(messages).flatMap(([key, value]): [string, string][] =>
    typeof value === "string" ? [[prefix + key, value]] : flatten(value, `${prefix}${key}.`),
  );
}

/** One line per message: its key, then the placeholders it uses. Languages differ in their plural forms. */
function shape(messages: object): string[] {
  return flatten(messages)
    .map(([key, value]) => [key, ...new Set(value.match(/\{\w+(?=[,}])/g)?.sort())].join(" "))
    .sort();
}

test("the three languages have the same keys and placeholders", () => {
  expect(shape(fr)).toContain("home.greeting {name");
  expect(shape(fr)).toContain("tickets.count {count {n");
  expect(shape(ar)).toEqual(shape(fr));
  expect(shape(en)).toEqual(shape(fr));
});

describe.each([["fr", fr], ["ar", ar], ["en", en]] as const)("%s", (locale, messages) => {
  test("every message can be formatted", () => {
    const t = createTranslator({
      locale,
      messages,
      onError: (error) => {
        throw error;
      },
    });
    const values = { name: "x", month: "x", period: "x", value: "x", meaning: "x", entity: "x", number: "1", numbers: "1, 2", page: "1", total: "2", actor: "x", from: "x", to: "x", when: "x", due: "x", hours: "x", days: "x", yes: "1", no: "2" };
    for (const [key] of flatten(messages)) {
      for (const count of [0, 1, 2, 5, 11, 100]) expect(t(key as "tickets.count", { ...values, count, max: count, n: String(count) })).not.toBe("");
    }
  });

  test("every value of the contract has a text", () => {
    expect(Object.keys(messages.statuses)).toEqual(contract.statusValues);
    expect(Object.keys(messages.moves)).toEqual(contract.statusValues);
    expect(Object.keys(messages.priorities)).toEqual(contract.priorityValues);
    expect(Object.keys(messages.categories)).toEqual(contract.categoryValues);
    expect(Object.keys(messages.services.icons)).toEqual(contract.serviceIconValues);
    expect(Object.keys(messages.calendar.days)).toEqual(contract.workingHoursDayValues);
    expect(Object.keys(messages.roles)).toEqual(contract.roleValues);
    expect(Object.keys(messages.ui.announcements)).toEqual(expect.arrayContaining([...contract.announcementLevelValues]));
    expect(Object.keys(messages.history)).toEqual(expect.arrayContaining([...contract.historyEntryTypeValues]));
  });
});
