"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

/** A link that leads to another page goes away with its page, and the keyboard would start again at the top of the window. */
export function KeepFocus() {
  const pathname = usePathname();
  const search = String(useSearchParams());
  const last = useRef(pathname + search);
  useEffect(() => {
    if (last.current === pathname + search) return;
    last.current = pathname + search;
    if (document.activeElement !== document.body) return;
    // In a list, past the filters: there are many of them
    const target = document.getElementById("results") ?? document.querySelector<HTMLElement>("#content h1");
    target?.setAttribute("tabindex", "-1");
    target?.focus({ preventScroll: true });
  }, [pathname, search]);
  return null;
}
