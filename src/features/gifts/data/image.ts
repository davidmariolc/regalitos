import sharp from "sharp";
import { maxImageBytes } from "../domain/gift";

export async function normalizeImage(bytes: Buffer) {
  if (!bytes.length || bytes.length > maxImageBytes) {
    throw new Error("image_size");
  }
  const image = sharp(bytes, {
    limitInputPixels: 40_000_000,
    failOn: "warning",
  });
  const { format } = await image.metadata();
  if (!["jpeg", "png", "webp"].includes(format)) {
    throw new Error("image_type");
  }
  return image
    .autoOrient()
    .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
    .webp()
    .toBuffer();
}
