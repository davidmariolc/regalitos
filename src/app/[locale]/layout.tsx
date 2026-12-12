import "@fontsource-variable/nunito";
import "../globals.css";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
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
  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider>
          <div className="mx-auto w-[min(100%-2rem,66rem)] pb-14 sm:w-[min(100%-4rem,66rem)]">
            <Header />
            <main id="main">{children}</main>
          </div>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
