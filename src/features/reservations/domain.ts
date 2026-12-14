import { z } from "zod";

const quantity = z.coerce.number().int().min(1).max(2_147_483_647);

export const reservationInput = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.email().max(254),
  quantity,
});

export const reservationCode = z.uuidv4();

export const reservationAction = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("cancel") }),
  z.object({ operation: z.literal("undo") }),
  z.object({ operation: z.literal("buy"), quantity }),
]);

const commitmentStatus = z.enum(["reserved", "purchased"]);

export const personalReservation = z.object({
  gift: z.string(),
  quantity: z.int().positive(),
  status: z.enum([...commitmentStatus.options, "cancelled", "removed"]),
  version: z.int().positive(),
});

export const creatorReservations = z.array(
  z.object({
    id: z.uuid(),
    name: z.string(),
    gift: z.string(),
    quantity: z.int().positive(),
    status: commitmentStatus,
  })
);

export type CreatorReservations = z.infer<typeof creatorReservations>;
export type PersonalReservation = z.infer<typeof personalReservation>;

export const reservationResult = z.object({
  status: z.enum([
    "pending",
    "confirmed",
    "unavailable",
    "expired",
    "closed",
    "invalid",
    "limited",
  ]),
  event_id: z.uuid().nullish(),
});

export const reservationPath = (purpose: "confirm" | "manage", code: string) =>
  `/reservation/${purpose}/${code}`;
