import "server-only";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { serviceClient } from "@/features/account/data/supabase";
import { getPathname } from "@/i18n/navigation";
import { reservationCode, reservationPath } from "../domain";

const message = z.object({
  kind: z.enum(["confirmation_requested", "confirmed"]),
  token: reservationCode,
  locale: z.enum(["en", "es"]),
  email: z.email(),
});

export async function deliverToTestMailbox(eventId?: string) {
  const url = process.env.RESERVATION_MAILPIT_URL;
  const site = process.env.SITE_URL;
  if (!(url && site && eventId)) {
    return;
  }

  try {
    const mailbox = new URL(url);
    if (mailbox.protocol !== "http:" || mailbox.hostname !== "127.0.0.1") {
      return;
    }
    const admin = serviceClient();
    const result = await admin?.rpc("reservation_test_email", {
      event_id: eventId,
    });
    const { data } = message.safeParse(result?.data);
    if (!data) {
      return;
    }

    const confirm = data.kind === "confirmation_requested";
    const path = getPathname({
      href: reservationPath(confirm ? "confirm" : "manage", data.token),
      locale: data.locale,
    });
    const link = new URL(path, site).href;
    const t = await getTranslations({
      locale: data.locale,
      namespace: "Reservations",
    });
    const sent = await fetch(new URL("/api/v1/send", mailbox), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        From: { Email: "regalitos@example.test" },
        To: [{ Email: data.email }],
        Subject: t(confirm ? "confirmHeading" : "manageHeading"),
        Text: t(confirm ? "confirmationEmail" : "managementEmail", { link }),
      }),
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });
    if (sent.ok) {
      await admin?.rpc("mark_reservation_test_email_sent", {
        event_id: eventId,
      });
    }
  } catch {
    // El evento queda en el buzón de salida si el buzón local no está disponible.
  }
}
