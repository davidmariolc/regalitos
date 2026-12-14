"use client";
import { Gift, Globe2, UserRound } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback } from "react";
import { getPathname, Link, usePathname } from "@/i18n/navigation";

export function Header() {
  const path = usePathname();
  const locale = useLocale();
  const targetLocale = locale === "en" ? "es" : "en";
  const privateList = path.startsWith("/share/") || path === "/lists/saved";
  const reservationLink =
    path === "/reservation/confirm" || path === "/reservation/manage";
  const t = useTranslations("Account");
  const leavePrivateList = useCallback(
    (event: { preventDefault: () => void }) => {
      if (privateList) {
        event.preventDefault();
        window.location.assign(getPathname({ href: "/", locale }));
      }
    },
    [locale, privateList]
  );
  const switchPrivateLanguage = useCallback(
    (event: { preventDefault: () => void }) => {
      if (privateList || reservationLink) {
        event.preventDefault();
        const localizedPath = getPathname({
          href: path,
          locale: targetLocale,
          forcePrefix: true,
        });
        const fragment = reservationLink ? window.location.hash : "";
        window.location.assign(`${localizedPath}${fragment}`);
      }
    },
    [path, reservationLink, privateList, targetLocale]
  );
  return (
    <header className="flex flex-wrap items-center justify-between gap-1 py-5 md:py-7">
      <Link
        className="flex items-center gap-1.5 text-xl font-black tracking-tight sm:text-3xl"
        href="/"
        onNavigate={leavePrivateList}
        prefetch={privateList ? false : undefined}
      >
        <Gift
          aria-hidden="true"
          className="text-primary size-7 sm:size-9"
          strokeWidth={2.5}
        />
        Regalitos
      </Link>
      <nav className="flex items-center gap-1 text-sm font-extrabold sm:gap-3">
        <Link
          className="hover:bg-accent flex min-h-11 items-center gap-2 rounded-full px-2 sm:px-3"
          href={path}
          locale={targetLocale}
          onNavigate={switchPrivateLanguage}
          prefetch={false}
        >
          <Globe2 aria-hidden="true" className="size-5" />
          <span lang={targetLocale}>
            {targetLocale === "es" ? "Español" : "English"}
          </span>
        </Link>
        {path === "/" && (
          <Link
            aria-label={t("account")}
            className="bg-accent text-primary-hover hover:bg-primary flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full hover:text-white sm:px-4"
            href="/account"
            prefetch={false}
          >
            <UserRound aria-hidden="true" className="size-5" />
            <span className="hidden sm:inline">{t("account")}</span>
          </Link>
        )}
      </nav>
    </header>
  );
}
