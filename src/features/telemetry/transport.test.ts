/** @vitest-environment node */
import { afterEach, expect, test, vi } from "vitest";
import { sendAnalytics } from "./posthog";
import { reportError } from "./sentry";

vi.mock("server-only", () => ({}));

const sentryEventId = /^[a-f0-9]{32}$/u;
const privateData =
  "Ana ana@example.test /es/share/private-code /es/reservation/manage#personal-code Libro secreto";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("PostHog recibe solo hitos con un identificador opaco y sin propiedades automáticas del visitante", async () => {
  const fetch = vi
    .fn()
    .mockImplementation(async () => new Response('{"status":1}'));
  vi.stubGlobal("fetch", fetch);
  vi.stubEnv("POSTHOG_PROJECT_TOKEN", "phc_test");
  const id = "22222222-2222-4222-8222-222222222222";
  const listKey = "a".repeat(64);
  const occurredAt = "2026-12-14T10:00:00.000Z";
  const rows = [
    {
      id,
      event: "list_shared",
      list_key: listKey,
      occurred_at: occurredAt,
      extra: privateData,
    },
  ];

  await expect(sendAnalytics(rows)).resolves.toBeUndefined();
  await sendAnalytics(rows);
  expect(fetch).toHaveBeenCalledTimes(2);
  const [url, options] = fetch.mock.calls[0];
  expect(String(url)).toBe("https://us.i.posthog.com/batch/");
  expect(options.headers).toEqual({ "Content-Type": "application/json" });
  expect(JSON.parse(options.body)).toEqual({
    api_key: "phc_test",
    batch: [
      {
        distinct_id: listKey,
        event: "list_shared",
        uuid: id,
        timestamp: occurredAt,
        properties: {
          list_key: listKey,
          $geoip_disable: true,
          $process_person_profile: false,
        },
      },
    ],
  });
  expect(options.body).toBe(fetch.mock.calls[1][1].body);
});

test("Sentry recibe una excepción agrupable sin mensajes, trazas, URLs ni datos de la solicitud", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response());
  vi.stubGlobal("fetch", fetch);
  vi.stubEnv("SENTRY_DSN", "https://key@project.ingest.sentry.io/123");
  const error = new TypeError(privateData);
  error.stack = privateData;

  await reportError(error, "shared-list");

  const [url, options] = fetch.mock.calls[0];
  expect(String(url)).toBe(
    "https://project.ingest.sentry.io/api/123/envelope/?sentry_key=key"
  );
  const [header, item, event] = options.body.split("\n").map(JSON.parse);
  expect(header).toEqual({ event_id: expect.stringMatching(sentryEventId) });
  expect(item).toEqual({ type: "event" });
  expect(event).toEqual({
    event_id: header.event_id,
    level: "error",
    platform: "javascript",
    timestamp: expect.any(Number),
    exception: {
      values: [{ type: "TypeError", value: "Regalitos: shared-list" }],
    },
    fingerprint: ["shared-list", "TypeError"],
  });
  expect(options.body).not.toContain(privateData);
});
