"use client";

import { useTranslations } from "next-intl";
import type { MouseEvent } from "react";
import { Menu } from "@/components/ui/menu";
import type { components } from "@/lib/api-schema";
import { spaced } from "@/lib/insert";

/** Puts a ready-made reply into the field `body` of the form around it, next to what is there already. */
export function ReplyTemplates({ templates }: { templates: components["schemas"]["Template"][] }) {
  const t = useTranslations("workplace");
  function insert({ currentTarget: button }: MouseEvent<HTMLButtonElement>, text: string) {
    button.closest<HTMLElement>("[popover]")?.hidePopover();
    const field = button.form?.elements.namedItem("body") as HTMLTextAreaElement;
    // While it is being sent
    if (field.readOnly) return;
    // At the end of the selection, never in place of it
    const at = field.selectionEnd;
    field.setRangeText(spaced(field.value.slice(0, at), text, field.value.slice(at)), at, at, "end");
    field.focus();
    // The form counts on it to know that something was typed
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
  return (
    <Menu label={t("templates")} icon="book" className="button-quiet noscript:hidden" menuClassName="max-h-80 w-80 max-w-[calc(100vw-2rem)] overflow-y-auto">
      {templates.map(({ id, title, body }) => (
        <button key={id} type="button" onClick={(event) => insert(event, body)} className="menu-item py-2">
          <span className="min-w-0">
            <bdi className="block font-semibold">{title}</bdi>
            <span dir="auto" className="line-clamp-2 text-muted">
              {body}
            </span>
          </span>
        </button>
      ))}
    </Menu>
  );
}
