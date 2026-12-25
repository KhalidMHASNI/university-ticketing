import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { qrCode } from "@/lib/qr";

const drawn = (text: string) => qrCode(text).map((row) => row.map((dark) => (dark ? "#" : ".")).join(""));

// These, and one of every length from 1 to 180, were read back without an error by ZXing 3.5.4
test("codes are those that an independent reader has understood", () => {
  const print = (text: string) => createHash("sha256").update(drawn(text).join("\n")).digest("hex").slice(0, 16);
  expect([1, 40, 90, 180].map((length) => print("https://tickets.example.org/fr/tickets/1".padEnd(length, "0").slice(0, length)))).toEqual(["576aa0d4f321153f", "d6568d8a4062ded8", "ab0b5266a08d27a0", "48d8c5f642f7c798"]);
});

test("a code grows with its text, up to a limit", () => {
  expect(drawn("a")).toHaveLength(21);
  expect(drawn("a".repeat(180))).toHaveLength(53);
  // Letters that take two bytes
  expect(drawn("ش".repeat(90))).toHaveLength(53);
  expect(() => qrCode("a".repeat(181))).toThrow();
});
