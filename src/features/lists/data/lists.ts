import "server-only";
import { notFound, redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { z } from "zod";

import {
  accountClient,
  verifiedCreator,
} from "@/features/account/data/supabase";
import { downloadImage, imagePath } from "@/features/gifts/data/storage";
import { listId, listSchema } from "../domain/list";
import { shareToken } from "../domain/share";

export async function creatorClient() {
  const client = await accountClient();
  if (!(client && (await verifiedCreator(client)))) {
    redirect(`/${await getLocale()}/login`);
  }
  return client;
}

export async function creatorLists() {
  return (await creatorClient()).from("gift_lists");
}

export async function myLists() {
  const lists = await creatorLists();
  const { data, error } = await lists
    .select()
    .order("updated_at", { ascending: false });
  return error ? null : listSchema.array().parse(data);
}

export async function getList(
  id: string,
  source?: Awaited<ReturnType<typeof creatorLists>>
) {
  if (!listId.safeParse(id).success) {
    notFound();
  }
  const lists = source ?? (await creatorLists());
  const { data, error } = await lists.select().eq("id", id).maybeSingle();
  if (error) {
    return null;
  }
  if (!data) {
    notFound();
  }
  return listSchema.parse(data);
}

const savedList = z.object({ name: z.string(), token: shareToken });

export async function savedLists() {
  const { data, error } = await (await creatorClient()).rpc("saved_gift_lists");
  return error ? null : savedList.array().parse(data);
}

export async function creatorCoverImage(id: string, image: string) {
  if (!(listId.safeParse(id).success && listId.safeParse(image).success)) {
    return null;
  }
  const result = await (await accountClient())
    ?.from("gift_lists")
    .select("id")
    .eq("id", id)
    .eq("cover_image_id", image)
    .maybeSingle();
  return result?.data ? downloadImage(imagePath(id, image, "cover")) : null;
}
