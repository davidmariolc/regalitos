import { Bookmark, Plus, Settings } from "lucide-react";
import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { createList } from "@/features/lists/actions";
import { listCoverPath, statuses } from "@/features/lists/domain/list";
import { ListPreview } from "@/features/lists/ui/list-preview";
import { getPathname, Link } from "@/i18n/navigation";
import { Button } from "@/shared/ui/button";
import type { GiftList } from "../domain/list";

export async function MyLists({
  lists,
  error,
}: {
  lists: GiftList[] | null;
  error?: string;
}) {
  const [t, locale] = await Promise.all([
    getTranslations("Lists"),
    getLocale(),
  ]);
  return (
    <>
      <div className="bg-accent flex flex-wrap items-center justify-between gap-4 rounded-[2rem] p-6 sm:p-9">
        <div>
          <h1 className="text-4xl font-black tracking-tight">{t("title")}</h1>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
            <a
              className="inline-flex items-center gap-2 font-bold hover:underline"
              href={getPathname({ href: "/lists/saved", locale })}
            >
              <Bookmark aria-hidden className="size-4" />
              {t("savedLists")}
            </a>
            <Link
              className="inline-flex items-center gap-2 font-bold hover:underline"
              href="/account"
              prefetch={false}
            >
              <Settings aria-hidden className="size-4" />
              {t("settings")}
            </Link>
          </div>
        </div>
        <form action={createList}>
          <Button type="submit">
            <Plus aria-hidden />
            {t("create")}
          </Button>
        </form>
      </div>
      {(!lists || error) && (
        <p className="text-destructive mt-6 font-bold" role="alert">
          {t("error")}
        </p>
      )}
      {lists?.length === 0 && (
        <div className="mt-10 text-center">
          <Image
            alt=""
            className="mx-auto"
            height={143}
            src="/present.svg"
            width={240}
          />
          <p className="text-lg font-bold">{t("empty")}</p>
        </div>
      )}
      {statuses.map((status) => {
        const group = lists?.filter((list) => list.status === status);
        return group?.length ? (
          <section className="mt-8" key={status}>
            <h2 className="mb-4 text-2xl font-black">
              {t(`groups.${status}`)} · {group.length}
            </h2>
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {group.map((list) => (
                <li key={list.id}>
                  <Link
                    className="border-border hover:border-primary block h-full overflow-hidden rounded-3xl border bg-white shadow-sm"
                    href={`/lists/${list.id}`}
                    prefetch={false}
                  >
                    <ListPreview
                      compact
                      cover={
                        list.cover_image_id
                          ? getPathname({
                              href: listCoverPath(list.id, list.cover_image_id),
                              locale,
                            })
                          : undefined
                      }
                      list={list}
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null;
      })}
    </>
  );
}
