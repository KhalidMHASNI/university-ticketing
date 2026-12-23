import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { Icon, type IconName } from "./icon";
import { LinkPending } from "./link-pending";

interface TabsProps {
  label: string;
  items: { href: string; label: string; icon?: IconName; count?: string; current: boolean }[];
}

/** Views of the same thing, each with its own address. */
export function Tabs({ label, items }: TabsProps) {
  return (
    <nav aria-label={label}>
      {/* On a phone four views make two even rows */}
      <ul className={`segmented ${items.length === 4 ? "max-sm:grid max-sm:grid-cols-2" : ""}`}>
        {items.map(({ href, label, icon, count, current }) => (
          <li key={href}>
            <Link href={href} aria-current={current ? "page" : undefined}>
              {icon && <Icon name={icon} className="size-4" />}
              {label}
              {count && <span className="font-normal text-muted">{count}</span>}
              <LinkPending />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

interface SegmentedProps {
  name: string;
  legend: string;
  value?: string;
  options: { value: string; label: ReactNode }[];
}

/** One choice among two to five, in a form. */
export function Segmented({ name, legend, value, options }: SegmentedProps) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-sm font-semibold">{legend}</legend>
      {/* key: the choice follows the address, also after the back button */}
      <div key={value} className="segmented">
        {options.map((option) => (
          <label key={option.value}>
            <input type="radio" name={name} value={option.value} defaultChecked={option.value === value} className="sr-only" />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
