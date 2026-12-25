"use client";

import { createContext, type ReactNode, useContext, useEffect } from "react";
import { signOutEverywhere } from "@/app/actions";
import { usePathname } from "@/i18n/navigation";
import { draftKey, eraseDrafts } from "@/lib/draft";

const SIGNED_OUT = "signed-out";
const Person = createContext<string | undefined>(undefined);

/** Says whose drafts the forms keep. Without a person, when the API does not answer, they keep none and erase none. */
export function Drafts({ person, children }: { person?: string; children: ReactNode }) {
  useEffect(() => {
    if (person) eraseDrafts(person);
    // Each tab has its own storage
    const channel = new BroadcastChannel(SIGNED_OUT);
    channel.onmessage = () => eraseDrafts();
    return () => channel.close();
  }, [person]);
  return <Person value={person}>{children}</Person>;
}

/** The address has no language here, so a draft survives a change of language. */
export function useDraftKey(form: string | undefined): string | undefined {
  const person = useContext(Person);
  const page = usePathname();
  return person && form ? draftKey(person, page, form) : undefined;
}

export function SignOutForm({ className, children }: { className?: string; children: ReactNode }) {
  function erase() {
    eraseDrafts();
    const channel = new BroadcastChannel(SIGNED_OUT);
    channel.postMessage(null);
    channel.close();
  }
  return (
    <form action={signOutEverywhere} onSubmit={erase} className={className}>
      {children}
    </form>
  );
}
