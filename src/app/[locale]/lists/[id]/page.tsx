import { getTranslations } from "next-intl/server";
import { listGifts } from "@/features/gifts/data/gifts";
import { getList } from "@/features/lists/data/lists";
import { ListEditor } from "@/features/lists/ui/list-editor";

export const metadata = { robots: { index: false, follow: false } };

export default async function EditList({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const list = await getList((await params).id);
  const gifts = list ? await listGifts(list.id) : null;
  if (!(list && gifts)) {
    const t = await getTranslations("Lists");
    return <p role="alert">{t("error")}</p>;
  }
  return (
    <ListEditor
      gifts={gifts}
      key={list.id}
      list={list}
      site={process.env.SITE_URL}
    />
  );
}
