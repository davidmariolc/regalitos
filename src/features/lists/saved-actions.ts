"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { creatorClient } from "./data/lists";
import { sharedPath, shareToken } from "./domain/share";

export async function updateSavedList(token: string, saved: boolean) {
  if (!shareToken.safeParse(token).success) {
    return false;
  }
  const { data } = await (await creatorClient()).rpc("set_saved_gift_list", {
    token,
    saved,
  });
  const locale = await getLocale();
  revalidatePath(`/${locale}/lists/saved`);
  revalidatePath(`/${locale}${sharedPath(token)}`);
  return data === true;
}
