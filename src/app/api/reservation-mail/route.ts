import { timingSafeEqual } from "node:crypto";
import { deliverReservationEmails } from "@/features/reservations/data/email";

export const maxDuration = 60;

export async function POST(request: Request) {
  const secret = process.env.RESERVATION_MAIL_SECRET;
  if (!secret) {
    return new Response(null, { status: 503 });
  }
  const expected = Buffer.from(`Bearer ${secret}`);
  const provided = Buffer.from(request.headers.get("authorization") ?? "");
  if (
    provided.length !== expected.length ||
    !timingSafeEqual(provided, expected)
  ) {
    return new Response(null, { status: 401 });
  }
  await deliverReservationEmails();
  return new Response(null, { status: 204 });
}
