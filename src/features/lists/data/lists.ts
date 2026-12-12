import "server-only";
import { notFound, redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import {
  accountClient,
  verifiedCreator,
} from "@/features/account/data/supabase";
import { listSchema } from "../domain/list";

export async function creatorLists() {
  const client = await accountClient();
  if (!(client && (await verifiedCreator(client)))) {
    redirect(`/${await getLocale()}/login`);
  }
  return client.from("gift_lists");
}

export async function myLists() {
  const lists = await creatorLists();
  const { data, error } = await lists
    .select()
    .order("updated_at", { ascending: false });
  return error ? null : listSchema.array().parse(data);
}

export async function getList(id: string) {
  const lists = await creatorLists();
  if (!z.uuid().safeParse(id).success) {
    notFound();
  }
  const { data, error } = await lists.select().eq("id", id).maybeSingle();
  if (error) {
    return null;
  }
  if (!data) {
    notFound();
  }
  return listSchema.parse(data);
}
