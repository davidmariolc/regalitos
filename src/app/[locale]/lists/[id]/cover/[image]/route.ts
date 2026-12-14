import { imageResponse } from "@/features/gifts/data/storage";
import { creatorCoverImage } from "@/features/lists/data/lists";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; image: string }> }
) {
  const { id, image } = await params;
  return imageResponse(await creatorCoverImage(id, image));
}
