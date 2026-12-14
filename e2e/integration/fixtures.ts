import type { BrowserContext } from "@playwright/test";
import { expect } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

import settings from "./settings.json" with { type: "json" };

const { site, api, mailpit } = settings;
const mailLink = /https?:\/\/[^\s\])]+/u;
const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";

function requireLocalStack() {
  if (
    process.env.SUPABASE_URL !== api ||
    process.env.SITE_URL !== site ||
    process.env.RESERVATION_MAILPIT_URL !== mailpit ||
    !key ||
    !process.env.SUPABASE_SECRET_KEY
  ) {
    throw new Error("Start the isolated stack with pnpm test:integration");
  }
}

export function guestClient() {
  requireLocalStack();
  return createClient(api, key, { auth: { persistSession: false } });
}

export async function signInCreator(
  identity: string,
  context?: BrowserContext
) {
  requireLocalStack();
  // Only the disposable test stack accepts password sign-in for seeded users.
  const email = `${identity}@example.test`;
  const password = "regalitos-integration-fixture";
  const sessionCookies = new Map<string, string>();
  const client = createServerClient(api, key, {
    cookieOptions: { httpOnly: true, sameSite: "lax" },
    cookies: {
      getAll: () =>
        Array.from(sessionCookies, ([name, value]) => ({ name, value })),
      setAll: async (cookies) => {
        for (const { name, value } of cookies) {
          sessionCookies.set(name, value);
        }
        await context?.addCookies(
          cookies.map(({ name, value }) => ({
            name,
            value,
            url: site,
            httpOnly: true,
          }))
        );
      },
    },
  });
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });
  expect(error).toBeNull();
  expect(data.user?.app_metadata.provider).toBe("google");
  return client;
}

export async function reservationMail(email: string, subject: string) {
  const search = new URL("/api/v1/search", mailpit);
  search.searchParams.set("query", `to:${email}`);
  let id: string | undefined;
  await expect
    .poll(
      async () => {
        const response = await fetch(search);
        expect(response.ok).toBe(true);
        const { messages } = (await response.json()) as {
          messages: { ID: string; Subject: string }[];
        };
        id = messages.find((message) => message.Subject === subject)?.ID;
        return id;
      },
      { timeout: 15_000 }
    )
    .toBeTruthy();
  const response = await fetch(`${mailpit}/api/v1/message/${id}`);
  expect(response.ok).toBe(true);
  const { Text } = (await response.json()) as { Text: string };
  const href = Text.match(mailLink)?.[0];
  expect(href).toBeTruthy();
  const url = new URL(String(href));
  expect(url.origin).toBe(site);
  return url;
}
