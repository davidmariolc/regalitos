"use server";
import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { creatorClient, getList } from "@/features/lists/data/lists";
import { importGift } from "./data/import";
import { removeImage, uploadImage } from "./data/storage";
import { defaultQuantity, giftDetails, shopLink } from "./domain/gift";

export async function suggestGift(list: string, link: string) {
  const result = shopLink.safeParse(link);
  if (!(result.success && (await getList(list)))) {
    return null;
  }
  return importGift(result.data);
}

async function refresh(list: string) {
  revalidatePath(`/${await getLocale()}/lists/${list}`);
}

export async function deleteGift(list: string, id: string) {
  if (!(z.uuid().safeParse(id).success && z.uuid().safeParse(list).success)) {
    return false;
  }
  const client = await creatorClient();
  const { data } = await client
    .from("gifts")
    .delete()
    .eq("list_id", list)
    .eq("id", id)
    .select("image_id")
    .maybeSingle();
  if (!data) {
    return false;
  }
  await removeImage(list, data.image_id);
  await refresh(list);
  return true;
}

function parseGift(form: FormData) {
  const values = Object.fromEntries(form);
  return giftDetails.safeParse({
    ...values,
    quantity: Number(values.quantity ?? defaultQuantity),
    price: values.price ? Number(values.price) : null,
    priority: values.priority || null,
  });
}
export async function saveGift(
  list: string,
  id: string | null,
  form: FormData
) {
  const parsed = parseGift(form);
  if (
    !(
      parsed.success &&
      z.uuid().nullable().safeParse(id).success &&
      (await getList(list))
    )
  ) {
    return "invalid";
  }
  const client = await creatorClient();
  const gifts = client.from("gifts");
  const previous = id
    ? (
        await gifts
          .select("image_id")
          .eq("list_id", list)
          .eq("id", id)
          .maybeSingle()
      ).data
    : null;
  if (id && !previous) {
    return "error";
  }
  const old = previous?.image_id ?? null;
  const file = form.get("photo");
  const upload =
    file instanceof File
      ? await uploadImage(list, file).catch(() => ({
          error: "imageUploadFailed" as const,
        }))
      : null;
  if (upload?.error) {
    return upload.error;
  }
  const image = upload?.id ?? null;
  const changes = {
    ...parsed.data,
    image_id: image ?? (form.has("remove") ? null : old),
  };
  const { data, error } = await writeGift(list, id, old, changes, client);
  if (!data) {
    await removeImage(list, image);
    return error?.message === "gift_limit" ? "limit" : "error";
  }
  if (old !== changes.image_id) {
    await removeImage(list, old);
  }
  await refresh(list);
  return null;
}

function writeGift(
  list: string,
  id: string | null,
  old: string | null,
  changes: z.infer<typeof giftDetails> & { image_id: string | null },
  client: Awaited<ReturnType<typeof creatorClient>>
) {
  const gifts = client.from("gifts");
  if (!id) {
    return gifts
      .insert({ ...changes, list_id: list })
      .select("id")
      .maybeSingle();
  }
  const update = gifts.update(changes).eq("list_id", list).eq("id", id);
  return (old ? update.eq("image_id", old) : update.is("image_id", null))
    .select("id")
    .maybeSingle();
}
