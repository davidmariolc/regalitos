import { z } from "zod";

export const defaultQuantity = 1;
export type GiftPriority = "love" | "like" | "nice";

export const giftSchema = z.object({
  name: z.string().trim().min(1),
  quantity: z.int().positive(),
});

export type Gift = z.infer<typeof giftSchema>;
