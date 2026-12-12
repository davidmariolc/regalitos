import { Gift, Globe2 } from "lucide-react";
import { useLocale } from "next-intl";
import { GiftList } from "@/features/gifts/ui/gift-list";
import { Link } from "@/i18n/navigation";

export const metadata = { robots: { index: false, follow: false } };

export default function Home() {
  const targetLocale = useLocale() === "en" ? "es" : "en";
  return (
    <div className="mx-auto w-[min(100%-2rem,66rem)] pb-14 sm:w-[min(100%-4rem,66rem)]">
      <header className="flex items-center justify-between py-5 md:py-7">
        <div className="flex items-center gap-2 text-2xl font-black tracking-tight sm:text-3xl">
          <Gift
            aria-hidden="true"
            className="text-primary size-8 sm:size-9"
            strokeWidth={2.5}
          />
          Regalitos
        </div>
        <Link
          className="hover:bg-accent flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-extrabold transition-colors"
          href="/"
          locale={targetLocale}
          prefetch={false}
        >
          <Globe2 aria-hidden="true" className="size-5" />
          <span lang={targetLocale}>
            {targetLocale === "es" ? "Español" : "English"}
          </span>
        </Link>
      </header>
      <main>
        <GiftList />
      </main>
    </div>
  );
}
