import { z } from "zod";
import { savedGift } from "@/features/gifts/domain/gift";
import { detailsSchema, listId } from "./list";

export const shareToken = z.uuidv4();
export const shareOperation = z.enum(["enable", "replace", "disable"]);

export const shareDetails = z.object({
  id: listId,
  mode: detailsSchema.shape.mode,
  token: shareToken.nullable(),
});

export const previewMetadata = detailsSchema.pick({ name: true, cover: true });
const sharedGift = savedGift.omit({ quantity: true, image_id: true }).extend({
  has_image: z.boolean(),
  units: z
    .object({
      available: z.int().nonnegative(),
      reserved: z.int().nonnegative(),
      purchased: z.int().nonnegative(),
    })
    .nullable(),
});

export const sharedList = detailsSchema
  .omit({ mode: true, step: true })
  .extend({
    gifts: sharedGift.array(),
    is_guest: z.boolean(),
    status: z.enum(["active", "closed"]),
  });

export const sharedPath = (token: string) => `/share/${token}`;

export type SharedGift = z.infer<typeof sharedGift>;
export type SharedList = z.infer<typeof sharedList>;
