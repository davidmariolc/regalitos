import { timingSafeEqual } from "node:crypto";
import { deliverAnalytics } from "@/features/telemetry/delivery";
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
  try {
    await deliverAnalytics();
    return new Response(null, { status: 204 });
  } catch (error) {
    await reportError(error, "analytics");
    return new Response(null, { status: 502 });
  }
}
