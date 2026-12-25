import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { administration, everywhere, pick } from "@/lib/client-messages";

/** With the texts that only administrators need. */
export default async function AdminLayout({ children }: LayoutProps<"/[locale]/admin">) {
  return <NextIntlClientProvider messages={pick(await getMessages(), [...everywhere, ...administration])}>{children}</NextIntlClientProvider>;
}
