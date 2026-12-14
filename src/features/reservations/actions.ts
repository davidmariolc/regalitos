"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { getLocale } from "next-intl/server";
import { accountClient } from "@/features/account/data/supabase";
import { listId } from "@/features/lists/domain/list";
import { shareToken } from "@/features/lists/domain/share";
import { reportError } from "@/features/telemetry/sentry";
import { deliverReservationEmails } from "./data/email";
import { getPersonalReservation } from "./data/reservations";
import {
  reservationAction,
  reservationCode,
  reservationEmailAddress,
  reservationInput,
  reservationResult,
} from "./domain";

function scheduleReservationEmail(eventId?: string | null) {
  if (eventId) {
    after(() => deliverReservationEmails(eventId));
  }
}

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
  if (result?.error) {
    const { error } = result;
    after(() => reportError(error, "reservation"));
  }
  const { data } = reservationResult.safeParse(result?.data);
  if (!data) {
    return "error";
  }
  scheduleReservationEmail(data.event_id);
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
  if (result?.error) {
    const { error } = result;
    after(() => reportError(error, "reservation"));
  }
  const { data } = reservationResult.safeParse(result?.data);
  scheduleReservationEmail(data?.event_id);
  return data?.status ?? "error";
}

export async function recoverReservationLink(
  token: string,
  _previous: boolean,
  form: FormData
): Promise<boolean> {
  const email = reservationEmailAddress.safeParse(form.get("email"));
  if (email.success && shareToken.safeParse(token).success) {
    await (await accountClient())?.rpc("recover_reservation_links", {
      token,
      guest_email: email.data,
    });
  }
  return true;
}

export async function openPersonalReservation(code: string) {
  return reservationCode.safeParse(code).success
    ? await getPersonalReservation(code)
    : null;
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
