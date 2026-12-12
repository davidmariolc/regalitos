import { z } from "zod";

export const defaultQuantity = 1;
export type GiftPriority = "love" | "like" | "nice";

export const giftSchema = z.object({
  name: z.string().trim().min(1),
  quantity: z.int().positive(),
});

export type Gift = z.infer<typeof giftSchema>;

export const demoGifts = giftSchema.extend({ id: z.int().positive() }).array();
export type DemoGift = z.infer<typeof demoGifts>[number];
