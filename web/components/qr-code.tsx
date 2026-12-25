import { qrCode } from "@/lib/qr";

/** Drawn here on the server: nobody outside learns what is in it. With the empty edge that readers need. */
export function QrCode({ text, label, className }: { text: string; label: string; className?: string }) {
  const rows = qrCode(text);
  const size = rows.length + 8;
  const path = rows.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join("");
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges" className={className}>
      <path d={path} fill="currentColor" />
    </svg>
  );
}
