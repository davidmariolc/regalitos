import { getTranslations } from "next-intl/server";
import { listGifts } from "@/features/gifts/data/gifts";
import { getList } from "@/features/lists/data/lists";
import { listCoverPath } from "@/features/lists/domain/list";
import { ListEditor } from "@/features/lists/ui/list-editor";
import {
  getCreatorReservations,
  reservationRealtime,
} from "@/features/reservations/data/reservations";
import { CreatorReservationSummary } from "@/features/reservations/ui/creator-reservations";
import { getPathname } from "@/i18n/navigation";
import { siteUrl } from "@/shared/lib/site-url";

export const metadata = { robots: { index: false, follow: false } };

export default async function EditList({
  params,
}: {
  params: Promise<{ id: string; locale: string }>;
}) {
  const { id, locale } = await params;
  const list = await getList(id);
  const [gifts, reservations] = await Promise.all([
    list ? listGifts(list.id) : null,
    list?.mode === "other" ? getCreatorReservations(list.id) : null,
  ]);
  if (!(list && gifts)) {
    const t = await getTranslations("Lists");
    return <p role="alert">{t("error")}</p>;
  }
  return (
    <ListEditor
      cover={
        list.cover_image_id
          ? getPathname({
              href: listCoverPath(id, list.cover_image_id),
              locale,
            })
          : undefined
      }
      gifts={gifts}
      key={list.id}
      list={list}
      site={siteUrl()?.origin}
    >
      {!!reservations && (
        <CreatorReservationSummary
          realtime={reservationRealtime()}
          reservations={reservations}
          token={
            list.status === "active" || list.status === "closed"
              ? list.share_token
              : null
          }
        />
      )}
    </ListEditor>
  );
}
