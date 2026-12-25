import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { Mona_Sans, Readex_Pro, Reem_Kufi } from "next/font/google";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { everywhere, pick } from "@/lib/client-messages";
import { readPreference } from "@/lib/preferences";
import "../globals.css";

const latin = Mona_Sans({
  subsets: ["latin"],
  // Titles are the same family, wider
  axes: ["wdth"],
  variable: "--font-latin",
  // The generated fallback is Arial, whose Arabic letters would come before the Arabic font
  adjustFontFallback: false,
});
const arabic = Readex_Pro({ subsets: ["arabic"], variable: "--font-arabic", adjustFontFallback: false });
// The title of the landing page in Arabic: font-display. Not preloaded: the other languages never need it
const kufic = Reem_Kufi({ subsets: ["arabic"], variable: "--font-kufic", adjustFontFallback: false, preload: false });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("app");
  return { title: { default: t("name"), template: `%s - ${t("name")}` }, description: t("description") };
}

export default async function RootLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const jar = await cookies();
  return (
    <html
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      data-theme={readPreference("theme", jar.get("theme")?.value)}
      data-sidebar={readPreference("sidebar", jar.get("sidebar")?.value)}
      className={`${latin.variable} ${arabic.variable} ${kufic.variable}`}
    >
      <body>
        <NextIntlClientProvider messages={pick(await getMessages(), everywhere)}>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
