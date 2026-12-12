import { z } from "zod";

export const defaultQuantity = 1;
export type GiftPriority = (typeof priorities)[number];

export const giftSchema = z.object({
  name: z.string().trim().min(1),
  quantity: z.int().positive(),
});

export type Gift = z.infer<typeof giftSchema>;

export const demoGifts = giftSchema.extend({ id: z.int().positive() }).array();
export type DemoGift = z.infer<typeof demoGifts>[number];

export const maxImageBytes = 5 * 1024 * 1024;

export const currencies = z.enum(["PEN", "USD"]);
export const priorities = ["love", "like", "nice"] as const;
export const shopLink = z
  .url({ protocol: /^https?$/u, normalize: true })
  .refine((value) => {
    if (!URL.canParse(value)) {
      return false;
    }
    const url = new URL(value);
    return !(url.username || url.password || url.port) && value.length <= 4096;
  });
export const giftDetails = giftSchema.extend({
  name: giftSchema.shape.name.max(250),
  quantity: z.int32().positive(),
  description: z.string().max(2000),
  price: z
    .number()
    .nonnegative()
    .max(9_999_999_999.99)
    .multipleOf(0.01)
    .nullable(),
  currency: currencies,
  priority: z.enum(priorities).nullable(),
  link: z.union([z.literal(""), shopLink]),
});
export const savedGift = giftDetails.extend({
  id: z.uuid(),
  image_id: z.uuid().nullable(),
});
export type SavedGift = z.infer<typeof savedGift> & { image?: string };
