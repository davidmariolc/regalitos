import type { NextRequest } from "next/server";
import { hasLocale } from "next-intl";
import { exchangeGoogleCode } from "@/features/account/data/supabase";
import { routing } from "@/i18n/routing";

function redirectAfterOAuth(path: string) {
  // No propagar las credenciales ni la descripción del error al volver del proveedor.
  return new Response(null, {
    status: 303,
    headers: {
      Location: `${path}#main`,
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
    return redirectAfterOAuth("/");
  }
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const error = params.get("error");
  if (error === "access_denied") {
    return redirectAfterOAuth(`/${locale}/login?status=cancelled`);
  }
  if (code && !error && (await exchangeGoogleCode(code))) {
    return redirectAfterOAuth(`/${locale}/account`);
  }
  return redirectAfterOAuth(`/${locale}/login?status=failed`);
}
