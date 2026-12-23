"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef } from "react";
import { IconButton } from "./button";
import { Notice, type NoticeTone } from "./notice";

interface ToastProps {
  tone?: NoticeTone;
  /** Set the state that shows it back to nothing */
  onClose: () => void;
  children: ReactNode;
}

const SUCCESS_MS = 6000;

/**
 * The outcome of something without a place in the page, such as a card that was moved. A form tells its own outcome.
 * A success goes away by itself; anything else stays until it is closed.
 */
export function Toast({ tone = "success", onClose, children }: ToastProps) {
  const t = useTranslations("ui");
  const layer = useRef<HTMLDivElement>(null);
  // Above an open dialog too
  useEffect(() => layer.current?.showPopover(), []);
  useEffect(() => {
    if (tone !== "success") return;
    const timer = setTimeout(onClose, SUCCESS_MS);
    return () => clearTimeout(timer);
  }, [tone, onClose]);
  return (
    <div
      ref={layer}
      popover="manual"
      role={tone === "danger" ? "alert" : "status"}
      className="fixed inset-auto inset-x-4 bottom-20 m-0 mx-auto w-fit max-w-md animate-rise rounded-md bg-transparent p-0 shadow-overlay lg:bottom-6"
    >
      <Notice tone={tone}>
        <div className="flex items-center gap-3">
          <div className="min-w-0 grow font-medium">{children}</div>
          <IconButton icon="close" label={t("close")} onClick={onClose} className="-my-1.5 -me-2 text-current" />
        </div>
      </Notice>
    </div>
  );
}
