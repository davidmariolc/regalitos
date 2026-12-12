import type { SetAllCookies } from "@supabase/ssr";
import type { NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { supabaseForRequest } from "@/features/account/data/supabase";
import { routing } from "@/i18n/routing";

const localize = createMiddleware(routing);

export default async function proxy(request: NextRequest) {
  if (!request.nextUrl.pathname.endsWith("/account")) {
    return localize(request);
  }
  const updates: Parameters<SetAllCookies>[0] = [];
  const client = supabaseForRequest({
    getAll: () => request.cookies.getAll(),
    setAll: (changes) => {
      for (const { name, value } of changes) {
        request.cookies.set(name, value);
      }
      updates.push(...changes);
    },
  });
  await client?.auth.getClaims();
  const response = localize(request);
  response.headers.set("Cache-Control", "private, no-store");
  for (const { name, value, options } of updates) {
    response.cookies.set(name, value, options);
  }
  return response;
}
export const config = { matcher: "/((?!api|_next|_vercel|.*\\..*).*)" };
