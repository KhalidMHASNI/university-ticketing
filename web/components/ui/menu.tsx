"use client";

import { type ReactNode, useId } from "react";
import { Icon, type IconName } from "./icon";

interface MenuProps {
  /** Names the button. Shown on it, unless `button` gives something else to show. */
  label: string;
  icon?: IconName;
  /** What the button shows instead of its label */
  button?: ReactNode;
  className?: string;
  /** Width and such of the part that opens */
  menuClassName?: string;
  /** Links and buttons with className="menu-item" */
  children: ReactNode;
}

/** A button, and the choices that hang from it. Opens without JavaScript. */
export function Menu({ label, icon, button, className = "button-secondary", menuClassName = "min-w-48", children }: MenuProps) {
  const id = useId();
  return (
    <>
      <button type="button" popoverTarget={id} className={className}>
        {icon && <Icon name={icon} />}
        {button ? (
          <>
            {button}
            <span className="sr-only">{label}</span>
          </>
        ) : (
          label
        )}
      </button>
      <Popover id={id} className={`popover ${menuClassName}`}>
        {children}
      </Popover>
    </>
  );
}

/** A popover that closes when one of its links is followed: the page changes under it, the browser does not know. */
export function Popover({ id, className, children }: { id: string; className: string; children: ReactNode }) {
  return (
    <div
      id={id}
      popover="auto"
      className={className}
      onClick={(event) => (event.target as Element).closest("a") && event.currentTarget.hidePopover()}
    >
      {children}
    </div>
  );
}
