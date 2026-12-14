"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getLocale } from "next-intl/server";
import { accountClient } from "@/features/account/data/supabase";
import { reportError } from "@/features/telemetry/sentry";
import { creatorClient } from "./data/lists";
import { isPreviewAgent } from "./domain/preview-agent";
import { shareDetails, shareOperation, shareToken } from "./domain/share";

export async function updateListShare(
  expected: { id: string; mode: string; token: string | null },
  form: FormData
) {
  const share = shareDetails.safeParse(expected);
  const operation = shareOperation.safeParse(form.get("operation"));
  if (!(share.success && operation.success)) {
    return "error";
  }
  const { id, mode, token } = share.data;
  const { data, error } = await (await creatorClient()).rpc(
    "manage_gift_list_share",
    {
      list_id: id,
      expected_mode: mode,
      expected_token: token,
      operation: operation.data,
    }
  );
  if (error) {
    return "error";
  }
  revalidatePath(`/${await getLocale()}/lists/${id}`);
  return data === "" || data === "changed" ? data : "error";
}

export async function recordGuestVisit(token: string) {
  const agent = (await headers()).get("user-agent") ?? "";
  if (isPreviewAgent(agent) || !shareToken.safeParse(token).success) {
    return;
  }
  const result = await (await accountClient())?.rpc(
    "record_shared_list_visit",
    {
      token,
    }
  );
  if (result?.error) {
    await reportError(result.error, "shared-list");
  }
}
