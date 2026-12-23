import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const css = readFileSync(`${import.meta.dirname}/../app/globals.css`, "utf8");
const colors = Object.fromEntries(
  [...css.matchAll(/--color-([\w-]+): light-dark\((#\w{6}), (#\w{6})\)/g)].map(([, name, light, dark]) => [name, { light, dark }]),
) as Record<string, { light: string; dark: string }>;

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(one: string, other: string) {
  const [low, high] = [luminance(one), luminance(other)].sort((a, b) => a - b) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

const glazes = ["blue", "green", "saffron", "clay", "lime"].map((glaze) => `tile-${glaze}`);
const surfaces = ["canvas", "surface", "raised", "sunken", "hover"];

/** What may be put on what. WCAG AA: 4.5 for text, 3 for the outline of a control, a drawing or the focus ring. */
const pairs: [number, string[], string[]][] = [
  [4.5, ["ink", "muted", "accent", "danger", "high", "waiting", "resolved", "note", "new", "progress", "closed"], surfaces],
  [4.5, ["ink"], ["new-soft", "progress-soft", "waiting-soft", "resolved-soft", "closed-soft", "danger-soft", "note-soft", "accent-soft"]],
  [4.5, ["on-accent"], ["accent", "accent-strong"]],
  [4.5, ["on-danger"], ["danger", "danger-strong"]],
  ...["new", "progress", "waiting", "resolved", "closed", "danger", "note", "accent"].map(
    (name): [number, string[], string[]] => [4.5, [name], [`${name}-soft`]],
  ),
  [4.5, ["muted", "accent"], ["note-soft"]],
  [3, ["control"], surfaces],
  [3, glazes, ["console", "tile-ground"]],
];

test("the frame is dark in both themes", () => {
  for (const front of ["ink", "muted", "accent"]) {
    expect(contrast(colors[front]!.dark, colors.console!.light)).toBeGreaterThan(4.5);
    expect(contrast(colors[front]!.dark, colors.console!.dark)).toBeGreaterThan(4.5);
  }
});

describe.each(["light", "dark"] as const)("%s theme", (theme) => {
  test("text and controls can be read", () => {
    const unreadable = pairs.flatMap(([least, fronts, backs]) =>
      fronts.flatMap((front) =>
        backs.flatMap((back) => {
          const ratio = contrast(colors[front]![theme], colors[back]![theme]);
          return ratio < least ? [`${front} on ${back}: ${ratio.toFixed(2)}, needs ${least}`] : [];
        }),
      ),
    );
    expect(unreadable).toEqual([]);
  });
});
