import { createTranslator, NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import ReceiptPage from "@/app/[locale]/(print)/tickets/[number]/receipt/page";
import { QrCode } from "@/components/qr-code";
import type { TicketDetail } from "@/lib/api";
import { receiptOf } from "@/lib/receipt";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";

vi.stubEnv("AUTH_URL", "https://tickets.test/x?secret=1");
const { shown } = vi.hoisted(() => ({ shown: {} as { ticket: unknown } }));
vi.mock("@/lib/api", () => ({ getTicket: async () => ({ ok: true, data: shown.ticket }) }));
vi.mock("next-intl/server", () => ({
  getTranslations: async (options: "receipt" | { locale: "fr" | "ar" }) =>
    typeof options === "string"
      ? createTranslator({ locale: "en", messages: en, namespace: options })
      : createTranslator({ locale: options.locale, messages: { fr, ar }[options.locale] }),
}));

const at = "2026-08-22T10:00:00Z";
const agent = { id: "a", name: "Agent secret" };
// What an agent gets from the API, with a secret in every part that can hold one
const ticket: TicketDetail = {
  number: 7,
  version: 0,
  entity: { id: "e", nameFr: "Établissement A", nameAr: "المؤسسة أ", nameEn: "Institution A" },
  service: { id: "s", nameFr: "Impression", nameAr: "الطباعة", nameEn: "Printing", icon: "PRINTING" },
  category: "HARDWARE",
  priority: "HIGH",
  status: "WAITING",
  subject: "Le sujet",
  description: "La description",
  requester: { id: "r", name: "Demandeur A" },
  assignee: agent,
  createdAt: at,
  updatedAt: at,
  dueAt: "2026-08-25T14:30:00Z",
  neededOn: null,
  neededBeforeDue: false,
  overdue: false,
  resolvedAt: null,
  widerProblem: false, journey: [],
  mainTicket: null,
  linkedTickets: [],
    servicePoints: [],
    closesOn: null,
  allowedStatuses: [],
  messages: [{ id: 1, author: agent, fromStaff: true, body: "note secret", points: [], internal: true, createdAt: at }],
  history: [{ id: 1, type: "ASSIGNEE", actor: agent, from: null, to: "to secret", at }],
  attachments: [{ id: "f", fileName: "file-secret.pdf", contentType: "application/pdf", size: 1, author: agent, internal: true, createdAt: at }],
  rating: { score: 1, comment: "rating secret", at },
};

async function render(changes: Partial<TicketDetail> = {}) {
  shown.ticket = { ...ticket, ...changes };
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={en}>
      {await ReceiptPage({ params: Promise.resolve({ locale: "en", number: "7" }), searchParams: Promise.resolve({}) })}
    </NextIntlClientProvider>,
  );
}

test("nothing internal is on the receipt, whoever prints it", async () => {
  // In case a later part of a ticket holds notes or files as well
  const html = await render({ later: "later secret" } as object);
  expect(html).toContain("Le sujet");
  expect(html).not.toMatch(/secret/i);
  expect(Object.keys(receiptOf(ticket)).filter((name) => /message|note|file|attachment|history|assignee|rating|version/i.test(name))).toEqual([]);
});

test("each fact is there in French and in Arabic, with the time in Morocco", async () => {
  const html = await render();
  for (const facts of [
    ["Établissement A", "المؤسسة أ"],
    ["Impression", "الطباعة"],
    [fr.categories.HARDWARE, ar.categories.HARDWARE],
    [fr.priorities.HIGH, ar.priorities.HIGH],
    [fr.statuses.WAITING, ar.statuses.WAITING],
    [fr.receipt.signature, ar.receipt.signature],
  ]) {
    for (const fact of facts) expect(html).toContain(fact);
  }
  expect(html.split("Demandeur A")).toHaveLength(3);
  // 14:30 is the time in UTC
  expect(html).toContain("15:30");
  expect(html).not.toContain("14:30");
});

test("the code holds the address of the ticket and nothing else", async () => {
  const code = renderToStaticMarkup(<QrCode text="https://tickets.test/tickets/7" label="" />);
  const [, path] = /d="([^"]+)"/.exec(code)!;
  expect(await render()).toContain(path);
});

test("only the start of a long description is on it, and is marked as cut", () => {
  const start = (description: string) => receiptOf({ ...ticket, description }).description;
  expect(start("short\ntext")).toBe("short\ntext");
  expect(start("😀".repeat(700))).toBe(`${"😀".repeat(600)}…`);
  expect(start("a\n".repeat(50)).split("\n")).toHaveLength(6);
});
