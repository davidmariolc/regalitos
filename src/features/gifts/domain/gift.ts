import { z } from "zod";

export const giftSchema = z.object({
  name: z.string().trim().min(1),
  quantity: z.int().positive(),
});

export type Gift = z.infer<typeof giftSchema>;
