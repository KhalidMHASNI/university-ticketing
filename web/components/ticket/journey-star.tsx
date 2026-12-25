"use client";

import { useState } from "react";
import { Star } from "@/components/ui/star";
import type { Status } from "@/lib/api";

/** The star of the ticket. A tile moves when the status does; when the last one is in its place there is a little joy. */
export function JourneyStar({ status, placed, className }: { status: Status; placed: number; className: string }) {
  const [before] = useState(status);
  return (
    <span className="relative shrink-0" aria-hidden="true">
      <Star placed={placed} className={className} />
      {status === "RESOLVED" && before !== status && (
        <span className="burst">
          {Array.from({ length: 10 }, (_, index) => (
            <i key={index} />
          ))}
        </span>
      )}
    </span>
  );
}
