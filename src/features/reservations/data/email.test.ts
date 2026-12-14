// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { deliverReservationEmails } from "./email";

vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", () => ({
  getTranslations: () => Promise.resolve((label: string) => label),
}));
vi.mock("@/i18n/navigation", () => ({
  getPathname: ({ href, locale }: { href: string; locale: string }) =>
    `/${locale}${href}`,
}));

const eventId = "a9000000-0000-4000-8000-000000000010";
const recipient = "invitado@example.test";

beforeEach(() => {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_BRANCH_URL", "regalitos-git-qa.example.test");
  vi.stubEnv("SITE_URL", "");
  vi.stubEnv("SUPABASE_URL", "https://preview-db.example.test");
  vi.stubEnv("SUPABASE_SECRET_KEY", "test-key");
  vi.stubEnv("RESEND_API_KEY", "test-resend-key");
  vi.stubEnv("RESERVATION_EMAIL_FROM", "regalitos@example.test");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("Preview con buzón de QA dirige el correo exclusivamente al buzón configurado", async () => {
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("SITE_URL", "https://regalitos-git-qa.example.test");
  vi.stubEnv("RESERVATION_PREVIEW_INBOX", "qa@example.test");
  const outbound: { to: string; text: string }[] = [];
  const fetch = vi.fn(
    (input: URL | string | Request, options?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (url.pathname.endsWith("/claim_reservation_email")) {
        return Response.json({
          id: eventId,
          lease: "a9000000-0000-4000-8000-000000000011",
          token: "a9000000-0000-4000-8000-000000000012",
          kind: "confirmation_requested",
          gift: "Libro",
          email: recipient,
          locale: "es",
        });
      }
      if (url.origin === "https://api.resend.com") {
        outbound.push(JSON.parse(String(options?.body)));
      }
      return Response.json(null);
    }
  );
  vi.stubGlobal("fetch", fetch);

  await deliverReservationEmails(eventId);

  expect(outbound).toEqual([
    expect.objectContaining({
      to: "qa@example.test",
      text: expect.stringContaining(
        "https://regalitos-git-qa.example.test/es/reservation/confirm#"
      ),
    }),
  ]);
  expect(JSON.stringify(outbound)).not.toContain(recipient);
});

test("Preview sin un buzón válido conserva los correos pendientes", async () => {
  vi.stubEnv("RESERVATION_PREVIEW_INBOX", "");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);

  await deliverReservationEmails(eventId);

  expect(fetch).not.toHaveBeenCalled();
});
