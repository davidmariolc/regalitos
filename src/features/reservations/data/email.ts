import "server-only";
import { z } from "zod";
import { serviceClient } from "@/features/account/data/supabase";
import { siteUrl } from "@/shared/lib/site-url";
import { renderReservationEmail, reservationEmail } from "./email-template";

function mailConfiguration() {
  const site = siteUrl();
  if (!site) {
    return null;
  }
  // Preview can only deliver to the inbox controlled by QA.
  const previewInbox =
    process.env.VERCEL_ENV === "preview"
      ? z.email().safeParse(process.env.RESERVATION_PREVIEW_INBOX).data
      : undefined;
  if (process.env.VERCEL_ENV === "preview" && !previewInbox) {
    return null;
  }
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESERVATION_EMAIL_FROM;
  if (key && from && site.protocol === "https:") {
    return { transport: "resend" as const, site, key, from, previewInbox };
  }
  const mailbox = URL.parse(process.env.RESERVATION_MAILPIT_URL ?? "");
  if (mailbox?.protocol === "http:" && mailbox.hostname === "127.0.0.1") {
    return { transport: "mailpit" as const, site, mailbox };
  }
  return null;
}

async function sendReservationEmail(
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
    const response = await fetch("https://api.resend.com/emails", {
      ...options,
      headers: {
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `reservation-email/${id}`,
      },
      body: JSON.stringify({
        from: config.from,
        to: config.previewInbox ?? to,
        ...content,
      }),
    });
    return response.ok;
  }

  // Mailpit no usa la clave de Resend. Busca el Message-ID por si el envío
  // anterior se guardó pero el servidor perdió la respuesta.
  const messageId = `${id}@regalitos.example.test`;
  const search = new URL("/api/v1/search", config.mailbox);
  search.searchParams.set("query", `message-id:${messageId}`);
  const existing = await fetch(search, { ...options, method: "GET" });
  if (!existing.ok) {
    return false;
  }
  const { messages } = z
    .object({ messages: z.array(z.object({ MessageID: z.string() })) })
    .parse(await existing.json());
  if (messages.some((message) => message.MessageID === messageId)) {
    return true;
  }

  const response = await fetch(new URL("/api/v1/send", config.mailbox), {
    ...options,
    signal: AbortSignal.timeout(4000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      From: { Email: "regalitos@example.test" },
      To: [{ Email: to }],
      Subject: content.subject,
      Text: content.text,
      HTML: content.html,
      Headers: { "Message-ID": `<${messageId}>` },
    }),
  });
  return response.ok;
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
      if (message.kind === "reminder") {
        const permission = await admin.rpc("authorize_reservation_reminder", {
          event_id: message.id,
          lease: message.lease,
        });
        if (permission.data !== true) {
          continue;
        }
      }
      const delivered = await sendReservationEmail(
        config,
        message.id,
        message.email,
        content
      );
      if (delivered) {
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
