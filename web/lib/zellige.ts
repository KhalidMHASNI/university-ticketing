/*
 * The one geometry of the drawings: eight-pointed stars that touch at their points, and the cross left between four of
 * them, cut into a square and four pointed tiles. A star is 48 wide and 48 from the next; all corners are whole numbers.
 */
export const PITCH = 48;

/** A star around the middle of a 48 by 48 square. Relative, so that `M` can put it anywhere. */
export const STAR = "l7 7h10v10l7 7-7 7v10h-10l-7 7-7-7h-10v-10l-7-7 7-7v-10h10z";
const SMALL_STAR = "l4 4h6v6l4 4-4 4v6h-6l-4 4-4-4h-6v-6l-4-4 4-4v-6h6z";
/** The four pointed tiles around the square of a cross, each from its point: above, end, below, start. */
const ARMS = [
  [0, -24, "l7 7v10h-14v-10z"],
  [24, 0, "l-7 7h-10v-14h10z"],
  [0, 24, "l-7-7v-10h14v10z"],
  [-24, 0, "l7-7h10v14h-10z"],
] as const;

export type Glaze = "blue" | "green" | "saffron" | "clay" | "lime";

/** From the star in the middle outwards. Eight rays of saffron lead to it: the ways of the entities to the unit. */
const RINGS: { star: Glaze; ray: Glaze; heart?: Glaze; square: Glaze; arm: Glaze }[] = [
  { star: "saffron", ray: "saffron", heart: "clay", square: "saffron", arm: "lime" },
  { star: "green", ray: "green", square: "clay", arm: "lime" },
  { star: "blue", ray: "blue", heart: "saffron", square: "saffron", arm: "blue" },
  { star: "clay", ray: "saffron", square: "lime", arm: "green" },
  { star: "green", ray: "blue", heart: "lime", square: "clay", arm: "blue" },
];

/** The lit tiles around a point, one group per ring and in it one path per glaze: few elements for many tiles. */
export function rosette(x: number, y: number) {
  const rings = RINGS.map(() => ({ tiles: new Map<Glaze, string>(), hearts: "" }));
  const put = (distance: number, part: "star" | "ray" | "square" | "arm", path: string) => {
    const ring = Math.round(distance);
    const { tiles } = rings[ring] ?? {};
    const glaze = RINGS[ring]?.[part];
    if (tiles && glaze) tiles.set(glaze, (tiles.get(glaze) ?? "") + path);
  };
  const last = RINGS.length;
  for (let column = -last; column <= last; column++) {
    for (let row = -last; row <= last; row++) {
      const [left, top] = [x + column * PITCH, y + row * PITCH];
      const distance = Math.hypot(column, row);
      const onRay = !column || !row || Math.abs(column) === Math.abs(row);
      put(distance, onRay ? "ray" : "star", `M${left} ${top - 24}${STAR}`);
      const ring = rings[Math.round(distance)];
      if (ring) ring.hearts += `M${left} ${top - 14}${SMALL_STAR}`;

      const cross = (dx: number, dy: number) => Math.hypot(column + 0.5 + dx / PITCH, row + 0.5 + dy / PITCH);
      put(cross(0, 0), "square", `M${left + 17} ${top + 17}h14v14h-14z`);
      for (const [dx, dy, arm] of ARMS) put(cross(dx * 0.6, dy * 0.6), "arm", `M${left + 24 + dx} ${top + 24 + dy}${arm}`);
    }
  }
  return rings.map(({ tiles, hearts }, index) => {
    const { heart } = RINGS[index]!;
    // The hearts lie on their stars, so they come last
    return [...tiles, ...(heart ? [[heart, hearts] as const] : [])].map(([glaze, path]) => ({ glaze, path }));
  });
}
