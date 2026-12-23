import { type ComponentProps, type ReactNode, useId } from "react";
import { Icon, type IconName } from "./icon";

// For forms that change the address, such as filters. Forms that save something use components/form.tsx.

interface Labelled {
  label: string;
  /** For a search box, whose icon says it */
  labelHidden?: boolean;
}

function Label({ htmlFor, label, labelHidden }: Labelled & { htmlFor: string }) {
  return (
    <label htmlFor={htmlFor} className={labelHidden ? "sr-only" : "mb-1 block text-sm font-semibold"}>
      {label}
    </label>
  );
}

/** key: the value follows the address, also after "clear" or the back button */
export function Select({ label, labelHidden, defaultValue = "", children, className = "", ...props }: Labelled & ComponentProps<"select"> & { children: ReactNode }) {
  const id = useId();
  return (
    <div className={`min-w-0 ${className}`}>
      <Label htmlFor={id} label={label} labelHidden={labelHidden} />
      <select key={String(defaultValue)} {...props} id={id} defaultValue={defaultValue} className="field">
        {children}
      </select>
    </div>
  );
}

export function Input({ label, labelHidden, icon, defaultValue = "", className = "", ...props }: Labelled & ComponentProps<"input"> & { icon?: IconName }) {
  const id = useId();
  return (
    <div className={`min-w-0 ${className}`}>
      <Label htmlFor={id} label={label} labelHidden={labelHidden} />
      <div className="relative">
        {icon && (
          <span className="pointer-events-none absolute inset-y-0 start-0 grid w-9 place-items-center text-muted">
            <Icon name={icon} />
          </span>
        )}
        <input key={String(defaultValue)} {...props} id={id} defaultValue={defaultValue} className={`field ${icon ? "ps-9" : ""}`} />
      </div>
    </div>
  );
}
