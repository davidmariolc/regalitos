import { timingSafeEqual } from "node:crypto";
import { serviceClient } from "@/features/account/data/supabase";
import { sendAnalytics } from "@/features/telemetry/posthog";
import { reportError } from "@/features/telemetry/sentry";

export async function POST(request: Request) {
  const secret = process.env.ANALYTICS_CRON_SECRET;
  if (!(secret && process.env.POSTHOG_PROJECT_TOKEN)) {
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
  const client = serviceClient();
  if (!client) {
    return new Response(null, { status: 503 });
  }

  try {
    const lease = crypto.randomUUID();
    const { data, error } = await client.rpc("claim_analytics_events", {
      lease,
    });
    if (error) {
      throw error;
    }
    if (data.length > 0) {
      await sendAnalytics(data);
      const completion = await client.rpc("finish_analytics_events", { lease });
      if (completion.error) {
        throw completion.error;
      }
    }
    return new Response(null, { status: 204 });
  } catch (error) {
    await reportError(error, "analytics");
    return new Response(null, { status: 502 });
  }
}
