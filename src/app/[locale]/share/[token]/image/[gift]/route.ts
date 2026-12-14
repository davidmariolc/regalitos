import { imageResponse } from "@/features/gifts/data/storage";
import { sharedGiftImage } from "@/features/lists/data/share";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string; gift: string }> }
) {
  const { token, gift } = await params;
  return imageResponse(await sharedGiftImage(token, gift));
}
