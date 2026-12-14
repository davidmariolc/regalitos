"use server";

import { refresh } from "next/cache";
import { getLocale } from "next-intl/server";
import { accountClient } from "@/features/account/data/supabase";
import { listId } from "@/features/lists/domain/list";
import { shareToken } from "@/features/lists/domain/share";
import { deliverToTestMailbox } from "./data/mailpit";
import {
  reservationAction,
  reservationCode,
  reservationInput,
  reservationResult,
} from "./domain";

export async function requestReservation(
  token: string,
  gift: string,
  _previous: string,
  form: FormData
): Promise<string> {
  const input = reservationInput.safeParse({
    name: form.get("name"),
    email: form.get("email"),
    quantity: form.get("quantity"),
  });
  if (
    !(
      input.success &&
      shareToken.safeParse(token).success &&
      listId.safeParse(gift).success
    )
  ) {
    return "invalid";
  }
  const result = await (await accountClient())?.rpc(
    "request_gift_reservation",
    {
      token,
      gift,
      guest_name: input.data.name,
      guest_email: input.data.email,
      units: input.data.quantity,
      language_code: await getLocale(),
    }
  );
  const { data } = reservationResult.safeParse(result?.data);
  if (!data) {
    return "error";
  }
  await deliverToTestMailbox(data.event_id);
  if (data.status === "pending" || data.status === "unavailable") {
    refresh();
  }
  return data.status;
}

export async function confirmReservation(code: string): Promise<string> {
  if (!reservationCode.safeParse(code).success) {
    return "unavailable";
  }
  const result = await (await accountClient())?.rpc(
    "confirm_gift_reservation",
    {
      code,
    }
  );
  const { data } = reservationResult.safeParse(result?.data);
  await deliverToTestMailbox(data?.event_id);
  return data?.status ?? "error";
}

export async function manageReservation(
  code: string,
  version: number,
  _previous: string,
  form: FormData
): Promise<string> {
  const input = reservationAction.safeParse({
    operation: form.get("operation"),
    quantity: form.get("quantity"),
  });
  if (!(input.success && reservationCode.safeParse(code).success)) {
    return "invalid";
  }
  const { data } = input;
  const result = await (await accountClient())?.rpc("manage_gift_reservation", {
    code,
    expected_version: version,
    operation: data.operation,
    units: data.operation === "buy" ? data.quantity : null,
  });
  if (result?.data === "ok" || result?.data === "changed") {
    refresh();
    return result.data;
  }
  return "error";
}
