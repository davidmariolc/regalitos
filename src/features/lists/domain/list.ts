import { z } from "zod";

export const occasions = [
  "birthday",
  "christmas",
  "wedding",
  "babyShower",
  "housewarming",
  "graduation",
  "other",
] as const;
export const covers = [
  "none",
  "birthday",
  "present",
  "books",
  "camera",
] as const;
export const steps = ["customize", "gifts", "preview"] as const;
export const statuses = ["draft", "active", "closed", "archived"] as const;

export const detailsSchema = z.object({
  name: z.string().max(120),
  mode: z.enum(["self", "other"]),
  occasion: z.enum(occasions),
  event_date: z.iso.date().nullable(),
  description: z.string().max(1000),
  cover: z.enum(covers),
  welcome: z.string().max(1000),
  step: z.enum(steps),
});

export const listSchema = detailsSchema.extend({
  id: z.uuid(),
  creator_id: z.uuid(),
  mode_locked: z.boolean(),
  status: z.enum(statuses),
  archived_from: z.enum(["draft", "active", "closed"]).nullable(),
});

export type ListDetails = z.infer<typeof detailsSchema>;
export type GiftList = z.infer<typeof listSchema>;

export function transition(list: GiftList, action: FormDataEntryValue | null) {
  switch (action) {
    case "activate":
      return list.status === "draft" && list.name.trim()
        ? { status: "active" }
        : null;
    case "close":
      return list.status === "active" ? { status: "closed" } : null;
    case "reopen":
      return list.status === "closed" ? { status: "active" } : null;
    case "archive":
      return list.status === "archived" ? null : { status: "archived" };
    case "restore":
      return list.status === "archived" ? { status: list.archived_from } : null;
    case "share":
      return list.status === "active" ? { mode_locked: true } : null;
    default:
      return null;
  }
}
