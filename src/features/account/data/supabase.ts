import "server-only";
import type { CookieMethodsServer } from "@supabase/ssr";
import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { siteUrl } from "@/shared/lib/site-url";
import { creatorFromIdentity } from "../domain/creator";

export function supabaseForRequest(store: CookieMethodsServer) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!(url && key)) {
    return null;
  }
  return createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: siteUrl()?.protocol === "https:",
    },
    cookies: store,
  });
}

export async function accountClient() {
  const store = await cookies();
  return supabaseForRequest({
    getAll: () => store.getAll(),
    setAll: (changes) => {
      for (const { name, value, options } of changes) {
        store.set(name, value, options);
      }
    },
  });
}

function toCreator(user?: User | null) {
  return (
    user &&
    creatorFromIdentity({
      id: user.id,
      email: user.email,
      provider: user.app_metadata.provider,
    })
  );
}

export async function exchangeGoogleCode(code: string) {
  const client = await accountClient();
  const result = await client?.auth.exchangeCodeForSession(code);
  return toCreator(result?.data.user);
}

export async function verifiedCreator(
  client: ReturnType<typeof supabaseForRequest>
) {
  return toCreator((await client?.auth.getUser())?.data.user);
}

export async function currentCreator() {
  const store = await cookies();
  // El proxy se ocupa de renovar las cookies antes de renderizar la página.
  const client = supabaseForRequest({
    getAll: () => store.getAll(),
    setAll: () => undefined,
  });
  return verifiedCreator(client);
}

// Sin cookies del usuario. Solo los módulos del servidor pueden usar la clave de administración.
export function serviceClient() {
  const url = process.env.SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!(url && secret)) {
    return null;
  }
  return createClient(url, secret, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function accountAdmin() {
  return serviceClient()?.auth.admin;
}
export function imageAdmin() {
  return serviceClient()?.storage.from("gift-images");
}
