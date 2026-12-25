import { initials } from "@/lib/initials";

/** Always next to the name, or in a control that says it: read aloud, it is nothing. */
export function Avatar({ name, className = "size-7 text-xs" }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-grid shrink-0 place-items-center rounded-[28%] bg-accent-soft font-semibold text-accent ${className}`}
    >
      {initials(name)}
    </span>
  );
}
