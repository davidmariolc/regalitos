"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { imageCleanup } from "@/features/gifts/data/gifts";

import { duplicateList } from "./data/duplicate";
import { creatorClient, creatorLists, getList } from "./data/lists";
import type { ListDetails } from "./domain/list";
import { changesSchema, listId, transitions } from "./domain/list";

export async function createList() {
  const lists = await creatorLists();
  const { data } = await lists.insert({ name: "" }).select("id").single();
  const path = `/${await getLocale()}/lists`;
  redirect(data ? `${path}/${data.id}` : `${path}?error=create`);
}

export async function saveList(id: string, values: Partial<ListDetails>) {
  const details = changesSchema.safeParse(values);
  if (!(listId.safeParse(id).success && details.success)) {
    return false;
  }
  const lists = await creatorLists();
  const { data } = await lists
    .update(details.data)
    .eq("id", id)
    .select("id")
    .maybeSingle();
  return Boolean(data);
}

export async function manageList(id: string, form: FormData) {
  const client = await creatorClient();
  const lists = client.from("gift_lists");
  const list = await getList(id, lists);
  if (!list) {
    return "error";
  }

  const path = `/${await getLocale()}/lists`;
  if (form.get("confirm") === "delete") {
    const cleanup = await imageCleanup(client, list.id);
    if (cleanup === null) {
      return "error";
    }
    const { data } = await lists
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (!data) {
      return "error";
    }
    await cleanup();
    revalidatePath(path);
    redirect(path);
  }
  const action = form.get("action");
  if (action === "duplicate") {
    const copy = await duplicateList(list, client);
    if (!copy) {
      return "duplicateFailed";
    }
    revalidatePath(path);
    redirect(`${path}/${copy}`);
  }
  const allowed = transitions(list);
  if (typeof action !== "string" || !Object.hasOwn(allowed, action)) {
    return "error";
  }
  const changes = allowed[action as keyof typeof allowed];
  if (!changes || (action === "activate" && !list.name.trim())) {
    return "error";
  }
  const { data, error } = await lists
    .update(changes)
    .eq("id", id)
    .eq("status", list.status)
    .eq("mode", list.mode)
    .select("id")
    .maybeSingle();
  if (!data) {
    return error?.message === "active_limit" ? "limit" : "error";
  }
  revalidatePath(`${path}/${id}`);
  revalidatePath(path);
  return "";
}
