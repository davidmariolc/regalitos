import { sharedGiftImage } from "@/features/lists/data/share";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string; gift: string }> }
) {
  const { token, gift } = await params;
  const image = await sharedGiftImage(token, gift);
  return new Response(image, {
    status: image ? 200 : 404,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "image/webp",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
