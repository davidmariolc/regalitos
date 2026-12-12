"use server";

import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { accountAdmin, accountClient, verifiedCreator } from "./data/supabase";

import { signInProvider } from "./domain/creator";

export async function signIn() {
  const locale = await getLocale();
  const site = process.env.SITE_URL;
  const client = await accountClient();
  if (!(client && site)) {
    redirect(`/${locale}/login?status=failed`);
  }
  const { data } = await client.auth.signInWithOAuth({
    provider: signInProvider,
    options: { redirectTo: new URL(`/${locale}/auth/callback`, site).href },
  });
  redirect(data.url ?? `/${locale}/login?status=failed`);
}

export async function signOut() {
  const locale = await getLocale();
  const client = await accountClient();
  const result = await client?.auth.signOut({ scope: "local" });
  redirect(
    result?.error ? `/${locale}/account?status=logoutFailed` : `/${locale}`
  );
}

export async function deleteAccount(expectedId: string, form: FormData) {
  const locale = await getLocale();
  const client = await accountClient();
  const user = await verifiedCreator(client);
  if (!(client && user)) {
    redirect(`/${locale}/login`);
  }
  if (form.get("confirm") !== "delete" || expectedId !== user.id) {
    redirect(`/${locale}/account`);
  }
  const admin = accountAdmin();
  if (!admin || (await client.auth.signOut({ scope: "global" })).error) {
    redirect(`/${locale}/account?status=deleteFailed`);
  }
  const { error } = await admin.deleteUser(user.id);
  redirect(`/${locale}/login?status=${error ? "deleteFailed" : "deleted"}`);
}
