import "server-only";
import { z } from "zod";

const eventRow = z.object({
  id: z.uuid(),
  event: z.enum([
    "user_registered",
    "list_created",
    "gift_added",
    "list_shared",
    "list_first_reservation_confirmed",
    "reservation_confirmed",
    "purchase_declared",
  ]),
  list_key: z.hash("sha256", { enc: "hex" }).nullable(),
  occurred_at: z.iso.datetime({ offset: true }),
});

export async function sendAnalytics(rows: unknown) {
  const token = process.env.POSTHOG_PROJECT_TOKEN;
  if (!token) {
    throw new Error("Missing PostHog project token");
  }

  const batch = z
    .array(eventRow)
    .parse(rows)
    .map((row) => ({
      distinct_id: row.list_key ?? row.id,
      event: row.event,
      uuid: row.id,
      timestamp: row.occurred_at,
      properties: {
        ...(row.list_key && { list_key: row.list_key }),
        $geoip_disable: true,
        $process_person_profile: false,
      },
    }));
  if (!batch.length) {
    return;
  }

  const url = new URL(
    "/batch/",
    process.env.POSTHOG_HOST || "https://us.i.posthog.com"
  );
  const response = await fetch(url, {
    method: "POST",
    body: JSON.stringify({ api_key: token, batch }),
    headers: { "Content-Type": "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new Error("PostHog rejected analytics");
  }
  const { status, quota_limited } = await response.json();
  if ((status !== "Ok" && status !== 1) || quota_limited?.length) {
    throw new Error("PostHog rejected analytics");
  }
}
