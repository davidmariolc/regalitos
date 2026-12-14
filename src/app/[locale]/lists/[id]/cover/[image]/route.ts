import { accountClient } from "@/features/account/data/supabase";
import {
  downloadImage,
  imagePath,
  imageResponse,
} from "@/features/gifts/data/storage";
import { listId } from "@/features/lists/domain/list";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; image: string }> }
) {
  const { id, image } = await params;
  if (!(listId.safeParse(id).success && listId.safeParse(image).success)) {
    return imageResponse(null);
  }
  const result = await (await accountClient())
    ?.from("gift_lists")
    .select("id")
    .eq("id", id)
    .eq("cover_image_id", image)
    .maybeSingle();
  return imageResponse(
    result?.data ? await downloadImage(imagePath(id, image, "cover")) : null
  );
}
