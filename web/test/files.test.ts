import { expect, test } from "vitest";
import { checkFile, isFileOutcome, judge, type PickedFile } from "@/lib/files";
import { formatSize } from "@/lib/format";
import { spaced } from "@/lib/insert";

const file = (name: string, size = 1, type = "") => ({ name, size, type }) as File;

test("a file is checked before it travels", () => {
  expect(checkFile(file("Scan.PDF"))).toBeUndefined();
  expect(checkFile(file("README", 1, "text/plain"))).toBeUndefined();
  expect(checkFile(file("setup.exe"))).toBe("type");
  expect(checkFile(file("a.pdf", 0))).toBe("empty");
  expect(checkFile(file("a.pdf", 10 * 1024 * 1024))).toBeUndefined();
  expect(checkFile(file("a.pdf", 10 * 1024 * 1024 + 1))).toBe("tooLarge");
});

test("only as many files as the ticket has room for, and refused ones take none", () => {
  const picked = ["a.pdf", "b.exe", "c.pdf", "d.pdf"].map((name, id): PickedFile => ({ id, file: file(name) }));
  // Failed for a reason that may be gone
  picked[0]!.problem = "unavailable";
  const { files, ready } = judge(picked, 2);
  expect(files.map(({ problem }) => problem)).toEqual(["unavailable", "type", undefined, "tooMany"]);
  expect(ready.map(({ id }) => id)).toEqual([0, 2]);
  expect(judge([{ ...picked[2]!, problem: "type" }], 2).ready).toEqual([]);
});

test("the address only says known outcomes", () => {
  expect(["added", "type", "unavailable"].every(isFileOutcome)).toBe(true);
  expect(["", "x", "toString", undefined, ["type"]].some(isFileOutcome)).toBe(false);
});

test("sizes are readable", () => {
  expect(formatSize(1, "en")).toBe("1 kB");
  expect(formatSize(2.44 * 1024 * 1024, "fr")).toMatch(/^2,4\sMo$/);
});

test("a ready-made reply gets an empty line on each side where there is text", () => {
  expect(spaced("", "R", "")).toBe("R");
  expect(spaced("Hello,", "R", "")).toBe("\n\nR");
  expect(spaced("Hello,\n", "R", "Bye")).toBe("\nR\n\n");
  expect(spaced("Hello,\n\n\n", "R", "\n\nBye")).toBe("R");
});
