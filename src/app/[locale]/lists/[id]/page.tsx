import { getTranslations } from "next-intl/server";
import { getList } from "@/features/lists/data/lists";
import { ListEditor } from "@/features/lists/ui/list-editor";

export const metadata = { robots: { index: false, follow: false } };

export default async function EditList({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const list = await getList((await params).id);
  if (!list) {
    const t = await getTranslations("Lists");
    return <p role="alert">{t("error")}</p>;
  }
  return <ListEditor key={list.id} list={list} />;
}
