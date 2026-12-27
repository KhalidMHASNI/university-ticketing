"use client";

import { Fragment, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

interface CopyCommandProps {
  command: string;
  texts: { copy: string; copied: string; failed: string };
}

/** A command for a terminal. Without JavaScript there is no button, and one click on the text selects all of it. */
export function CopyCommand({ command, texts }: CopyCommandProps) {
  const id = useId();
  const code = useRef<HTMLElement>(null);
  const [outcome, setOutcome] = useState<"copied" | "failed">();
  async function copy() {
    // Empty in between, so that a second copy is announced as well
    setOutcome(undefined);
    try {
      await navigator.clipboard.writeText(command);
      setOutcome("copied");
    } catch {
      // Refused, or not there at all: browsers only have it on HTTPS and localhost
      getSelection()?.selectAllChildren(code.current!);
      setOutcome("failed");
    }
  }
  return (
    <div className="mt-2 rounded-md bg-sunken p-3">
      <code ref={code} id={id} dir="ltr" className="block font-mono text-sm [overflow-wrap:anywhere] select-all">
        {/* Only cut between words: "-" at the end of a line and "-client-id" on the next would be read wrongly */}
        {command.split(" ").map((word, index) => (
          <Fragment key={index}>
            {index > 0 && " "}
            <span className="inline-block max-w-full">{word}</span>
          </Fragment>
        ))}
      </code>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 noscript:hidden">
        <Button icon={outcome === "copied" ? "check" : "copy"} aria-describedby={id} onClick={copy}>
          {texts.copy}
        </Button>
        <p role="status" className="text-sm text-muted">
          {outcome && texts[outcome]}
        </p>
      </div>
    </div>
  );
}
