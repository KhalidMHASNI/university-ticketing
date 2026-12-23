"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useId, useRef } from "react";
import { IconButton } from "./button";
import { Icon, type IconName } from "./icon";

interface DialogProps {
  /** The words on the button that opens it */
  trigger: string;
  icon?: IconName;
  triggerClassName?: string;
  title: string;
  children: ReactNode;
}

/** A button, and the dialog it opens. Escape, the close button and a click beside it close it. */
export function Dialog({ trigger, icon, triggerClassName = "button-secondary", title, children }: DialogProps) {
  const t = useTranslations("ui");
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      {/* The commands open and close it before, or without, JavaScript */}
      <button
        type="button"
        {...{ command: "show-modal", commandfor: id }}
        onClick={() => dialog.current?.open || dialog.current?.showModal()}
        className={triggerClassName}
      >
        {icon && <Icon name={icon} />}
        {trigger}
      </button>
      <dialog
        ref={dialog}
        id={id}
        aria-labelledby={`${id}-title`}
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
        className="dialog"
      >
        <div className="p-5">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 id={`${id}-title`} className="text-xl">
              {title}
            </h2>
            <IconButton
              icon="close"
              label={t("close")}
              {...{ command: "close", commandfor: id }}
              onClick={() => dialog.current?.close()}
              className="-me-2 -mt-1"
            />
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}
