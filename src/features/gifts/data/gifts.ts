import "server-only";
import { imageAdmin } from "@/features/account/data/supabase";
import { creatorClient } from "@/features/lists/data/lists";
import type { SavedGift } from "../domain/gift";
import { savedGift } from "../domain/gift";
import { imagePath } from "./storage";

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
    gift.image_id ? [imagePath(list, gift.image_id)] : []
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
      ? (urls.get(imagePath(list, gift.image_id)) ?? undefined)
      : undefined,
  }));
}

// Recoger las referencias con RLS antes del borrado en cascada. Solo se
// eliminan los archivos si se ha confirmado el borrado de la lista o cuenta.
export async function imageCleanup(
  client: Awaited<ReturnType<typeof creatorClient>>,
  list?: string
) {
  const [gifts, covers] = await Promise.all([
    listImagePaths(client, "gift", list),
    listImagePaths(client, "cover", list),
  ]);
  if (!(gifts && covers)) {
    return null;
  }
  const paths = [...gifts, ...covers];
  return async () => {
    const bucket = imageAdmin();
    for (let start = 0; start < paths.length; start += 500) {
      // biome-ignore lint/performance/noAwaitInLoops: Limitar los borrados simultáneos en Storage.
      await bucket?.remove(paths.slice(start, start + 500));
    }
  };
}

const imageSources = {
  gift: { table: "gifts", listColumn: "list_id", imageColumn: "image_id" },
  cover: {
    table: "gift_lists",
    listColumn: "id",
    imageColumn: "cover_image_id",
  },
} as const;

async function listImagePaths(
  client: Awaited<ReturnType<typeof creatorClient>>,
  kind: keyof typeof imageSources,
  list?: string
) {
  const { table, listColumn, imageColumn } = imageSources[kind];
  const paths: string[] = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const query = client
      .from(table)
      .select(`${listColumn},${imageColumn}`)
      .not(imageColumn, "is", null)
      .order("id")
      .range(offset, offset + size - 1);
    if (list) {
      query.eq(listColumn, list);
    }
    // biome-ignore lint/performance/noAwaitInLoops: La página anterior determina si quedan más archivos.
    const { data } = await query.overrideTypes<
      Record<string, string | null>[],
      { merge: false }
    >();
    if (!data) {
      return null;
    }
    for (const row of data) {
      const image = row[imageColumn];
      const listId = row[listColumn];
      if (image && listId) {
        paths.push(imagePath(listId, image, kind));
      }
    }
    if (data.length < size) {
      return paths;
    }
  }
}
