import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { savedLists } from "@/features/lists/data/lists";
import { sharedPath } from "@/features/lists/domain/share";
import { PrivateListContent } from "@/features/lists/ui/private-list-content";
import { SaveListButton } from "@/features/lists/ui/save-list-button";
import { getPathname, Link } from "@/i18n/navigation";

export const metadata = { robots: { index: false, follow: false } };

export default async function SavedLists({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const [{ locale }, t, lists] = await Promise.all([
    params,
    getTranslations("SavedLists"),
    savedLists(),
  ]);
  return (
    <PrivateListContent className="mx-auto max-w-3xl">
      <Link
        className="inline-flex min-h-11 items-center gap-2 font-extrabold hover:underline"
        href="/lists"
        prefetch={false}
      >
        <ArrowLeft aria-hidden className="size-4" />
        {t("back")}
      </Link>
      <div className="bg-accent mt-3 rounded-[2rem] p-6 sm:p-9">
        <h1 className="text-4xl font-black tracking-tight">{t("title")}</h1>
      </div>
      {!lists && (
        <p className="text-destructive mt-6 font-bold" role="alert">
          {t("error")}
        </p>
      )}
      {lists?.length === 0 && <p className="mt-6 font-bold">{t("empty")}</p>}
      {!!lists?.length && (
        <ul className="mt-6 grid gap-3">
          {lists.map(({ name, token }) => (
            <li
              className="border-border flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-white p-4"
              key={token}
            >
              <a
                className="text-lg font-extrabold wrap-anywhere hover:underline"
                href={getPathname({ href: sharedPath(token), locale })}
              >
                {name}
              </a>
              <SaveListButton saved token={token} />
            </li>
          ))}
        </ul>
      )}
    </PrivateListContent>
  );
}
