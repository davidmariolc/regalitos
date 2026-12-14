import "server-only";
import { imageAdmin } from "@/features/account/data/supabase";
import { normalizeImage } from "./image";

export function imagePath(
  list: string,
  image: string,
  kind: "gift" | "cover" = "gift"
) {
  return kind === "cover"
    ? `${list}/cover/${image}.webp`
    : `${list}/${image}.webp`;
}

export async function uploadImage(list: string, file: File, kind?: "cover") {
  const bytes = await normalizeImage(
    Buffer.from(await file.arrayBuffer())
  ).catch(() => null);
  if (!bytes) {
    return { error: "badImage" } as const;
  }
  const id = crypto.randomUUID();
  const result = await imageAdmin()?.upload(imagePath(list, id, kind), bytes, {
    contentType: "image/webp",
  });
  return result?.data ? { id } : ({ error: "imageUploadFailed" } as const);
}

export async function removeImage(
  list: string,
  image: string | null,
  kind?: "cover"
) {
  if (image) {
    await imageAdmin()?.remove([imagePath(list, image, kind)]);
  }
}

export async function downloadImage(path: string) {
  const image = await imageAdmin()?.download(path, {}, { cache: "no-store" });
  return image?.data ?? null;
}

export function imageResponse(image: Blob | null) {
  return new Response(image, {
    status: image ? 200 : 404,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "image/webp",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
