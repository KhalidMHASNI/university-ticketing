import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { delay, poll } from "@/lib/polling";

const MINUTE = 60_000;
let page: EventTarget & { hidden: boolean };
let stop: () => void = () => {};

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  page = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal("document", page);
});

afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const pass = (minutes: number) => vi.advanceTimersByTimeAsync(minutes * MINUTE);
const show = (visible: boolean) => {
  page.hidden = !visible;
  page.dispatchEvent(new Event("visibilitychange"));
};

test("asks every minute, and less and less often while it fails", async () => {
  const ask = vi.fn(async () => {});
  stop = poll(ask);
  await pass(3);
  expect(ask).toHaveBeenCalledTimes(3);
  ask.mockRejectedValue(new Error());
  await pass(1 + 2 + 4 - 0.1);
  expect(ask).toHaveBeenCalledTimes(5);
  expect(delay(50, 0.5)).toBe(16 * MINUTE);
});

test("a hidden page asks nothing, and catches up once when it is shown again", async () => {
  const ask = vi.fn(async () => {});
  stop = poll(ask);
  show(false);
  await pass(60);
  expect(ask).not.toHaveBeenCalled();
  show(true);
  await pass(0.01);
  expect(ask).toHaveBeenCalledTimes(1);
  // Going back and forth does not make it ask more
  for (let i = 0; i < 5; i++) {
    show(false);
    show(true);
  }
  await pass(0.5);
  expect(ask).toHaveBeenCalledTimes(1);
});

test("a page left alone stops asking, so that the session can end", async () => {
  const ask = vi.fn(async () => {});
  stop = poll(ask);
  await pass(120);
  expect(ask.mock.calls.length).toBeLessThanOrEqual(10);
  const before = ask.mock.calls.length;
  page.dispatchEvent(new Event("pointermove"));
  await pass(0.01);
  expect(ask).toHaveBeenCalledTimes(before + 1);
});

test.each([401, 404])("signed out or gone (%i): never again", async (cause) => {
  const ask = vi.fn().mockRejectedValue(new Error("", { cause }));
  stop = poll(ask);
  await pass(5);
  show(false);
  show(true);
  await pass(5);
  expect(ask).toHaveBeenCalledTimes(1);
});
