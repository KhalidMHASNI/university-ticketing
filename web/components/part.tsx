import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Result } from "@/lib/api";
import { Notice } from "./ui/notice";

/** A part of a page that has its own data: without it, it says so and the rest of the page stays. */
export function Part<T>({ result, children }: { result: Result<T>; children: (data: T) => ReactNode }) {
  const t = useTranslations("failures");
  if (result.ok) return children(result.data);
  return (
    <Notice tone="warning" title={t(`${result.failure}.title`)}>
      {t(`${result.failure}.text`)}
    </Notice>
  );
}
