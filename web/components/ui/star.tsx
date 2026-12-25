/** A star of four tiles, one for each station of a ticket, clockwise. The drawing of the logo, see also app/icon.svg. */
const tiles = [
  "M16.65 16.27L20.55 25.68L25.68 25.68L25.68 20.01L29.69 16.00L26.07 12.37z",
  "M15.73 16.65L6.32 20.55L6.32 25.68L11.99 25.68L16.00 29.69L19.63 26.07z",
  "M15.35 15.73L11.45 6.32L6.32 6.32L6.32 11.99L2.31 16.00L5.93 19.63z",
  "M16.27 15.35L25.68 11.45L25.68 6.32L20.01 6.32L16.00 2.31L12.37 5.93z",
];

interface StarProps {
  /** How many tiles are in their place. When it changes, they move there: see .star in globals.css */
  placed?: number;
  /** The last tile in the warm colour */
  spark?: boolean;
  className?: string;
}

export function Star({ placed = 4, spark, className = "" }: StarProps) {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" className={`star shrink-0 overflow-visible ${className}`} aria-hidden="true">
      {tiles.map((tile, index) => (
        <g key={tile}>
          {placed < 4 && <path d={tile} opacity="0.22" />}
          <path d={tile} data-tile={index} data-placed={index < placed} className={spark && index === 3 ? "fill-spark" : undefined} />
        </g>
      ))}
    </svg>
  );
}
