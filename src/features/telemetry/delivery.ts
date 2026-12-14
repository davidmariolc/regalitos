import "server-only";
import { serviceClient } from "@/features/account/data/supabase";
import { sendAnalytics } from "./posthog";

export async function deliverAnalytics() {
  const client = serviceClient();
  if (!client) {
    throw new Error("Missing analytics database configuration");
  }

  const lease = crypto.randomUUID();
  const { data, error } = await client.rpc("claim_analytics_events", { lease });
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
}
