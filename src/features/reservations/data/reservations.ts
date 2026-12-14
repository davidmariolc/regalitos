import "server-only";
import { accountClient } from "@/features/account/data/supabase";
import { creatorReservations, personalReservation } from "../domain";

export async function getPersonalReservation(code: string) {
  const result = await (await accountClient())?.rpc(
    "personal_gift_reservation",
    { code }
  );
  return personalReservation.safeParse(result?.data).data ?? null;
}

export async function getCreatorReservations(list: string) {
  const result = await (await accountClient())?.rpc(
    "creator_gift_reservations",
    { target_list_id: list }
  );
  return creatorReservations.safeParse(result?.data).data ?? null;
}

export function reservationRealtime() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : null;
}
