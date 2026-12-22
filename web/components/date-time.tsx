import { useLocale } from "next-intl";
import { formatDate } from "@/lib/format";

export function DateTime({ value }: { value: string }) {
  return <time dateTime={value}>{formatDate(value, useLocale())}</time>;
}
