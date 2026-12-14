import "server-only";
import { accountClient, imageAdmin } from "@/features/account/data/supabase";
import { listId } from "../domain/list";
import { previewMetadata, sharedList, shareToken } from "../domain/share";

export async function sharedMetadata(token: string) {
  if (!shareToken.safeParse(token).success) {
    return null;
  }
  const data = await (await accountClient())?.rpc("shared_list_metadata", {
    token,
  });
  return data?.data ? previewMetadata.parse(data.data) : null;
}

export async function sharedGallery(token: string) {
  if (!shareToken.safeParse(token).success) {
    return null;
  }
  const data = await (await accountClient())?.rpc("shared_list_gallery", {
    token,
  });
  return data?.data ? sharedList.parse(data.data) : null;
}

export async function sharedGiftImage(token: string, gift: string) {
  if (
    !(shareToken.safeParse(token).success && listId.safeParse(gift).success)
  ) {
    return null;
  }
  const path = await (await accountClient())?.rpc("shared_gift_image_path", {
    token,
    gift_id: gift,
  });
  if (typeof path?.data !== "string") {
    return null;
  }
  const image = await imageAdmin()?.download(
    path.data,
    {},
    { cache: "no-store" }
  );
  return image?.data ?? null;
}
