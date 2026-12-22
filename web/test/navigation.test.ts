import { expect, test } from "vitest";
import { currentHref, navigation } from "@/lib/navigation";

const hrefs = (role: Parameters<typeof navigation>[0]) => navigation(role).map(({ href }) => href);

test("only a requester opens tickets, only an admin manages entities and users", () => {
  expect(hrefs("REQUESTER")).toEqual(["/home", "/tickets", "/tickets/new"]);
  expect(hrefs("AGENT")).toEqual(["/home", "/tickets"]);
  expect(hrefs("ADMIN")).toEqual(["/home", "/tickets", "/admin/entities", "/admin/users"]);
});

test("the most specific link is the current one", () => {
  expect(currentHref(hrefs("REQUESTER"), "/tickets/new")).toBe("/tickets/new");
  expect(currentHref(hrefs("REQUESTER"), "/tickets/12")).toBe("/tickets");
  expect(currentHref(hrefs("REQUESTER"), "/ticketsx")).toBeUndefined();
});
