"use client";

import { useLinkStatus } from "next/link";

/** Inside a <Link>: lights the loading line, then shows the skeleton, while its page is on the way. */
export function LinkPending() {
  return useLinkStatus().pending ? <span data-pending hidden /> : null;
}
