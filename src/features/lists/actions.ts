"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { creatorLists, getList } from "./data/lists";
import type { ListDetails } from "./domain/list";
import { detailsSchema, transition } from "./domain/list";

export async function createList() {
  const lists = await creatorLists();
  const { data } = await lists.insert({ name: "" }).select("id").single();
  const path = `/${await getLocale()}/lists`;
  redirect(data ? `${path}/${data.id}` : `${path}?error=create`);
}

export async function saveList(id: string, values: ListDetails) {
  const details = detailsSchema.safeParse(values);
  if (!(z.uuid().safeParse(id).success && details.success)) {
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

export async function manageList(
  id: string,
  _previous: string,
  form: FormData
) {
  const lists = await creatorLists();
  if (!z.uuid().safeParse(id).success) {
    return "error";
  }
  const path = `/${await getLocale()}/lists`;
  if (form.get("confirm") === "delete") {
    const { data } = await lists
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (!data) {
      return "error";
    }
    revalidatePath(path);
    redirect(path);
  }
  const list = await getList(id);
  const changes = list && transition(list, form.get("action"));
  if (!(list && changes)) {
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
