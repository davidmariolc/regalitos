import "server-only";
import { serviceClient } from "@/features/account/data/supabase";
import { renderReservationEmail, reservationEmail } from "./email-template";

function mailConfiguration() {
  const site = URL.parse(process.env.SITE_URL ?? "");
  if (!site) {
    return null;
  }
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESERVATION_EMAIL_FROM;
  if (key && from && site.protocol === "https:") {
    return { transport: "resend" as const, site, key, from };
  }
  const mailbox = URL.parse(process.env.RESERVATION_MAILPIT_URL ?? "");
  if (mailbox?.protocol === "http:" && mailbox.hostname === "127.0.0.1") {
    return { transport: "mailpit" as const, site, mailbox };
  }
  return null;
}

function sendReservationEmail(
  config: NonNullable<ReturnType<typeof mailConfiguration>>,
  id: string,
  to: string,
  content: Awaited<ReturnType<typeof renderReservationEmail>>
) {
  const options = {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(4000),
  } as const;
  if (config.transport === "resend") {
    return fetch("https://api.resend.com/emails", {
      ...options,
      headers: {
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `reservation-email/${id}`,
      },
      body: JSON.stringify({ from: config.from, to, ...content }),
    });
  }
  return fetch(new URL("/api/v1/send", config.mailbox), {
    ...options,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      From: { Email: "regalitos@example.test" },
      To: [{ Email: to }],
      Subject: content.subject,
      Text: content.text,
      HTML: content.html,
    }),
  });
}

export async function deliverReservationEmails(eventId?: string) {
  const config = mailConfiguration();
  const admin = serviceClient();
  if (!(config && admin)) {
    return;
  }

  const deadline = Date.now() + 40_000;
  const limit = eventId ? 1 : 40;
  for (
    let attempt = 0;
    attempt < limit && Date.now() < deadline;
    attempt += 1
  ) {
    try {
      // biome-ignore lint/performance/noAwaitInLoops: Reclamar cada envío justo antes de entregarlo evita adelantar el envío de recordatorios.
      const claim = await admin.rpc("claim_reservation_email", {
        target_event_id: eventId ?? null,
      });
      if (claim.error || !claim.data) {
        return;
      }
      const { data: message } = reservationEmail.safeParse(claim.data);
      if (!message) {
        continue;
      }
      const content = await renderReservationEmail(message, config.site);
      const response = await sendReservationEmail(
        config,
        message.id,
        message.email,
        content
      );
      if (response.ok) {
        await admin.rpc("finish_reservation_email", {
          event_id: message.id,
          lease: message.lease,
        });
      }
    } catch {
      // Cron reintenta al vencer la concesión. No se registra el contenido del correo.
    }
  }
}
