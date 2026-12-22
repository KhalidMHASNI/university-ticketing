import type { ReactNode } from "react";

export function Message({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <>
      <h1 className="text-3xl font-bold text-balance text-carbon">{title}</h1>
      <p className="mt-3 mb-6 max-w-[65ch]">{text}</p>
      {children}
    </>
  );
}
