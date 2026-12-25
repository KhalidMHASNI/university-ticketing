import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { Arrived } from "./arrived";

/** Whether this session has not been on this page yet. */
export async function isFirstVisit(page: "home" | "list") {
  return !(await cookies()).get(`arrived-${page}`);
}

/** What is inside makes an entrance on the first visit, and is simply there afterwards: see globals.css. */
export function Arrival({ page, first, children }: { page: "home" | "list"; first: boolean; children: ReactNode }) {
  return (
    <div data-arrive={first ? "" : undefined}>
      {children}
      {first && <Arrived page={page} />}
    </div>
  );
}
