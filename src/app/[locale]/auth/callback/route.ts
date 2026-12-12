import type { NextRequest } from "next/server";
import { hasLocale } from "next-intl";
import { accountClient } from "@/features/account/data/supabase";
import { routing } from "@/i18n/routing";

function finish(path: string) {
  // No propagar las credenciales ni la descripción del error al volver del proveedor.
  return new Response(null, {
    status: 303,
    headers: {
      Location: path,
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "private, no-store",
    },
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ locale: string }> }
) {
  const { locale } = await context.params;
  if (!hasLocale(routing.locales, locale)) {
    return finish("/");
  }
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const error = params.get("error");
  if (error === "access_denied") {
    return finish(`/${locale}/login?status=cancelled`);
  }
  if (code && !error) {
    const client = await accountClient();
    const result = await client?.auth.exchangeCodeForSession(code);
    if (result?.data.user?.app_metadata.provider === "google") {
      return finish(`/${locale}/account`);
    }
  }
  return finish(`/${locale}/login?status=failed`);
}
