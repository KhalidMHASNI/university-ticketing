import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { Readex_Pro } from "next/font/google";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { everywhere, pick } from "@/lib/client-messages";
import { readPreference } from "@/lib/preferences";
import "../globals.css";

// A file with the Latin letters only: next/font/google brings every script of a family, and the Arabic letters of this one are
// lighter than those of Readex. The generated fallback is Arial, which has Arabic letters as well.
const latin = localFont({ src: "../fonts/fustat-latin.woff2", weight: "200 800", variable: "--font-latin", adjustFontFallback: false });
// The name, the titles and the large figures, in both scripts drawn by the same hand
const display = localFont({ src: "../fonts/kufam-latin.woff2", weight: "400 900", variable: "--font-kufam", adjustFontFallback: false });
const displayArabic = localFont({ src: "../fonts/kufam-arabic.woff2", weight: "400 900", variable: "--font-kufam-arabic", adjustFontFallback: false, preload: false });
const arabic = Readex_Pro({ subsets: ["arabic"], variable: "--font-arabic", adjustFontFallback: false });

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
      className={`${latin.variable} ${arabic.variable} ${display.variable} ${displayArabic.variable}`}
    >
      <body>
        <NextIntlClientProvider messages={pick(await getMessages(), everywhere)}>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
