"use client";

import { Button } from "@/components/ui/button";

/** Not there without JavaScript: say in its place, with `noscript:block`, that the browser can print. */
export function PrintButton({ label }: { label: string }) {
  return (
    <Button variant="primary" icon="printer" onClick={() => window.print()} className="noscript:hidden">
      {label}
    </Button>
  );
}
