import "server-only";
import { imageAdmin } from "@/features/account/data/supabase";
import { creatorClient } from "@/features/lists/data/lists";
import type { SavedGift } from "../domain/gift";
import { savedGift } from "../domain/gift";
import { normalizeImage } from "./image";

function path(list: string, image: string) {
  return `${list}/${image}.webp`;
}

export async function listGifts(list: string): Promise<SavedGift[] | null> {
  const client = await creatorClient();
  const { data, error } = await client
    .from("gifts")
    .select(
      "id,name,quantity,description,price,currency,link,priority,image_id"
    )
    .eq("list_id", list)
    .order("created_at");
  if (error) {
    return null;
  }
  const gifts = savedGift.array().parse(data);
  const paths = gifts.flatMap((gift) =>
    gift.image_id ? [path(list, gift.image_id)] : []
  );
  if (!paths.length) {
    return gifts;
  }
  const result = await client.storage
    .from("gift-images")
    .createSignedUrls(paths, 3600);
  const urls = new Map(result.data?.map((row) => [row.path, row.signedUrl]));
  return gifts.map((gift) => ({
    ...gift,
    image: gift.image_id
      ? (urls.get(path(list, gift.image_id)) ?? undefined)
      : undefined,
  }));
}

export async function uploadImage(list: string, file: File) {
  const bytes = await normalizeImage(
    Buffer.from(await file.arrayBuffer())
  ).catch(() => null);
  if (!bytes) {
    return { error: "badImage" } as const;
  }
  const id = crypto.randomUUID();
  const result = await imageAdmin()?.upload(path(list, id), bytes, {
    contentType: "image/webp",
  });
  return result?.data ? { id } : ({ error: "imageUploadFailed" } as const);
}

export async function removeImage(list: string, image: string | null) {
  if (image) {
    await imageAdmin()?.remove([path(list, image)]);
  }
}

// Recoger las referencias con RLS antes del borrado en cascada. Solo se
// eliminan los archivos si se ha confirmado el borrado de la lista o cuenta.
export async function imageCleanup(
  client: Awaited<ReturnType<typeof creatorClient>>,
  list?: string
) {
  const paths: string[] = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const query = client
      .from("gifts")
      .select("list_id,image_id")
      .not("image_id", "is", null)
      .order("id")
      .range(offset, offset + size - 1);
    if (list) {
      query.eq("list_id", list);
    }
    // biome-ignore lint/performance/noAwaitInLoops: La página anterior determina si quedan más archivos.
    const { data } = await query;
    if (!data) {
      return null;
    }
    for (const row of data) {
      if (row.image_id) {
        paths.push(path(row.list_id, row.image_id));
      }
    }
    if (data.length < size) {
      break;
    }
  }
  return async () => {
    const bucket = imageAdmin();
    for (let start = 0; start < paths.length; start += size) {
      // biome-ignore lint/performance/noAwaitInLoops: Limitar los borrados simultáneos en Storage.
      await bucket?.remove(paths.slice(start, start + size));
    }
  };
}
