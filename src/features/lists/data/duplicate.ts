import "server-only";
import { imageAdmin, serviceClient } from "@/features/account/data/supabase";
import { imagePath } from "@/features/gifts/data/storage";
import type { GiftList } from "../domain/list";
import type { creatorClient } from "./lists";

export async function duplicateList(
  list: GiftList,
  client: Awaited<ReturnType<typeof creatorClient>>
) {
  const { data: rows } = await client
    .from("gifts")
    .select("image_id")
    .eq("list_id", list.id)
    .not("image_id", "is", null);
  const service = serviceClient();
  const storage = imageAdmin();
  if (!(rows && service && storage)) {
    return null;
  }

  const id = crypto.randomUUID();
  const images = rows.map((row) => row.image_id as string);
  const cover = list.cover_image_id;
  const copies = images.map((image) => ({
    source: imagePath(list.id, image),
    target: imagePath(id, image),
  }));
  if (cover) {
    copies.push({
      source: imagePath(list.id, cover, "cover"),
      target: imagePath(id, cover, "cover"),
    });
  }

  const cleanup = async () => {
    if (copies.length) {
      await storage.remove(copies.map(({ target }) => target));
    }
  };

  for (let offset = 0; offset < copies.length; offset += 8) {
    // biome-ignore lint/performance/noAwaitInLoops: Limitar las copias simultáneas en Storage.
    const results = await Promise.allSettled(
      copies
        .slice(offset, offset + 8)
        .map(({ source, target }) => storage.copy(source, target))
    );
    if (
      results.some(
        (result) => result.status === "rejected" || !result.value.data
      )
    ) {
      await cleanup();
      return null;
    }
  }

  const { data, error } = await service.rpc("duplicate_gift_list", {
    source_id: list.id,
    owner_id: list.creator_id,
    copy_id: id,
    copied_cover: cover,
    copied_images: images,
  });

  if (error) {
    // Si se perdió la respuesta, comprobar el borrador antes de limpiar sus imágenes.
    const written = await client
      .from("gift_lists")
      .select("id")
      .eq("id", id)
      .maybeSingle();
    if (written.error) {
      return null;
    }
    if (written.data) {
      return id;
    }
  }
  if (data === true) {
    return id;
  }
  await cleanup();
  return null;
}
