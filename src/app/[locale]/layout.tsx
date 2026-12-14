import "@fontsource-variable/nunito";
import "../globals.css";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { routing } from "@/i18n/routing";
import { Header } from "../header";

export const metadata = {
  title: "Regalitos",
};

export default async function RootLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  const t = await getTranslations({ locale, namespace: "Home" });
  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider>
          <div className="mx-auto w-[min(100%-2rem,66rem)] pb-14 sm:w-[min(100%-4rem,66rem)]">
            <a
              className="focus:bg-background sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:px-4 focus:py-2 focus:font-extrabold"
              href="#main"
            >
              {t("skip")}
            </a>
            <Header />
            <main id="main" tabIndex={-1}>
              {children}
            </main>
          </div>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
