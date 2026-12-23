import type { ComponentProps, ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { Icon, type IconName } from "./icon";

const variants = {
  primary: "button",
  secondary: "button-secondary",
  quiet: "button-quiet",
  danger: "button-danger",
} as const;

interface Look {
  variant?: keyof typeof variants;
  icon?: IconName;
  children: ReactNode;
}

/** For client components and links in a menu. The button that sends a form is SubmitButton in components/form.tsx. */
export function Button({ variant = "secondary", icon, children, className = "", ...props }: Look & ComponentProps<"button">) {
  return (
    <button type="button" {...props} className={`${variants[variant]} ${className}`}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

export function ButtonLink({ variant = "secondary", icon, children, className = "", ...props }: Look & ComponentProps<typeof Link>) {
  return (
    <Link {...props} className={`${variants[variant]} ${className}`}>
      {icon && <Icon name={icon} />}
      {children}
    </Link>
  );
}

interface IconButtonProps extends Omit<ComponentProps<"button">, "children"> {
  icon: IconName;
  /** Read aloud, and shown when the pointer rests on it */
  label: string;
}

export function IconButton({ icon, label, className = "", ...props }: IconButtonProps) {
  return (
    <button type="button" title={label} {...props} className={`button-quiet aspect-square px-0 ${className}`}>
      <Icon name={icon} />
      <span className="sr-only">{label}</span>
    </button>
  );
}
