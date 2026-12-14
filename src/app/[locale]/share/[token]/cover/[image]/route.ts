import { imageResponse } from "@/features/gifts/data/storage";
import { sharedCoverImage } from "@/features/lists/data/share";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string; image: string }> }
) {
  const { token, image } = await params;
  return imageResponse(await sharedCoverImage(token, image));
}
