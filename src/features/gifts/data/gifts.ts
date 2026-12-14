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
    listImagePaths(client, "gifts", "image_id", list),
    listImagePaths(client, "gift_lists", "cover_image_id", list),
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

async function listImagePaths(
  client: Awaited<ReturnType<typeof creatorClient>>,
  table: "gifts" | "gift_lists",
  column: "image_id" | "cover_image_id",
  list?: string
) {
  const paths: string[] = [];
  const listColumn = table === "gifts" ? "list_id" : "id";
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const query = client
      .from(table)
      .select(`${listColumn},${column}`)
      .not(column, "is", null)
      .order("id")
      .range(offset, offset + size - 1);
    if (list) {
      query.eq(listColumn, list);
    }
    // biome-ignore lint/performance/noAwaitInLoops: La página anterior determina si quedan más archivos.
    const { data } = await query;
    if (!data) {
      return null;
    }
    for (const row of data as unknown as Record<string, string>[]) {
      if (row[column]) {
        paths.push(
          imagePath(
            row[listColumn],
            row[column],
            table === "gifts" ? "gift" : "cover"
          )
        );
      }
    }
    if (data.length < size) {
      return paths;
    }
  }
}
