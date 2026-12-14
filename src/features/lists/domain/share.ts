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

export const previewMetadata = detailsSchema
  .pick({ name: true, cover: true })
  .extend({
    cover_image_id: z.uuid().optional(),
  });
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
    can_save: z.boolean(),
    cover_image_id: z.uuid().nullable(),
    gifts: sharedGift.array(),
    is_saved: z.boolean(),
    is_guest: z.boolean(),
    show_availability: z.boolean().optional(),
    next_expiry: z.iso.datetime({ offset: true }).nullable().optional(),
    status: z.enum(["active", "closed"]),
  });

export const sharedPath = (token: string) => `/share/${token}`;

export type SharedGift = z.infer<typeof sharedGift>;
export type SharedList = z.infer<typeof sharedList>;

export const unitStates = ["available", "reserved", "purchased"] as const;

export function filterSharedGifts(
  gifts: SharedGift[],
  {
    status,
    budget,
    currency,
    priority,
  }: {
    status: string;
    budget: string;
    currency: string;
    priority: string;
  }
) {
  const max = budget === "" ? null : Number(budget);

  return gifts.filter(
    (gift) =>
      (!status ||
        unitStates.some(
          (state) => state === status && !!gift.units?.[state]
        )) &&
      (max === null || (gift.price !== null && gift.price <= max)) &&
      (!currency || (gift.price !== null && gift.currency === currency)) &&
      (!priority || gift.priority === priority)
  );
}
