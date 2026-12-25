"use client";

import { useEffect } from "react";

/** Without JavaScript the entrance is made each time, which does no harm. */
export function Arrived({ page }: { page: string }) {
  useEffect(() => {
    document.cookie = `arrived-${page}=1; path=/; samesite=lax`;
  }, [page]);
  return null;
}
