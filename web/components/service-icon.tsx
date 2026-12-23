import { Icon, type IconName } from "@/components/ui/icon";
import type { Service } from "@/lib/api";

export const serviceIcons: Record<Service["icon"], IconName> = {
  ACCOUNT: "user",
  NETWORK: "wifi",
  LEARNING: "learning",
  RECORDS: "folder",
  EXAM: "checklist",
  VIDEO: "video",
  EQUIPMENT: "screen",
  SOFTWARE: "window",
  WEBSITE: "globe",
  PRINTING: "printer",
  OTHER: "services",
};

/** The drawing of a service of the catalogue. Decoration: its name stands next to it. */
export function ServiceIcon({ icon, className = "size-10" }: { icon: Service["icon"]; className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-md bg-closed-soft text-closed ${className}`}>
      <Icon name={serviceIcons[icon]} className="size-1/2" />
    </span>
  );
}
