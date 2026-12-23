import { expect, test } from "vitest";
import { rosette } from "@/lib/zellige";

test("the light comes in over five rings, to one star in the middle", () => {
  const rings = rosette(240, 226);
  expect(rings).toHaveLength(5);
  expect(rings[0]![0]).toEqual({ glaze: "saffron", path: expect.stringMatching(/^M240 202l/) });
  // Its heart is the last of its ring, or the star would cover it
  expect(rings[0]!.at(-1)).toEqual({ glaze: "clay", path: expect.stringMatching(/^M240 212l/) });
});

test("no tile is laid twice, and the pattern is the same from every side", () => {
  const tiles = rosette(0, 0).flatMap((ring) => ring.flatMap(({ path }) => path.split("M").slice(1)));
  expect(new Set(tiles).size).toBe(tiles.length);
  const stars = rosette(0, 0).map((ring) => ring.flatMap(({ path }) => path.match(/l7 7h10v10l7 7-7/g) ?? []).length);
  expect(stars).toEqual([1, 8, 12, 16, 32]);
});
