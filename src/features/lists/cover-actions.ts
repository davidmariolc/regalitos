"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { removeImage, uploadImage } from "@/features/gifts/data/storage";
import { creatorClient, getList } from "./data/lists";

export async function saveListCover(id: string, form: FormData) {
  const file = form.get("cover");
  if (!(file instanceof File || form.has("remove"))) {
    return "badImage";
  }
  const client = await creatorClient();
  const lists = client.from("gift_lists");
  const list = await getList(id, lists);
  if (!list) {
    return "imageUploadFailed";
  }

  const upload =
    file instanceof File ? await uploadImage(id, file, "cover") : null;
  if (upload?.error) {
    return upload.error;
  }
  const image = upload?.id ?? null;
  const previous = list.cover_image_id;
  const update = lists.update({ cover_image_id: image }).eq("id", id);
  const { data, error } = await (previous
    ? update.eq("cover_image_id", previous)
    : update.is("cover_image_id", null)
  )
    .select("id")
    .maybeSingle();
  if (!data) {
    // Una respuesta perdida puede ocultar una escritura confirmada.
    const written = error
      ? await client
          .from("gift_lists")
          .select("cover_image_id")
          .eq("id", id)
          .maybeSingle()
      : null;
    if (written?.error) {
      return "imageUploadFailed";
    }
    if (written?.data?.cover_image_id !== image) {
      await removeImage(id, image, "cover");
      return "imageUploadFailed";
    }
  }

  await removeImage(id, previous, "cover");
  const path = `/${await getLocale()}/lists`;
  revalidatePath(path);
  revalidatePath(`${path}/${id}`);
  return null;
}
