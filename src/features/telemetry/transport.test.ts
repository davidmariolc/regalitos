/** @vitest-environment node */
import { afterEach, expect, test, vi } from "vitest";
import { onRequestError } from "@/instrumentation";
import { sendAnalytics } from "./posthog";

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
    .mockImplementation(async () => new Response('{"status":"Ok"}'));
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

  await onRequestError(
    error,
    { path: privateData, method: "POST", headers: { referer: privateData } },
    {
      routePath: "/[locale]/share/[token]",
      routeType: "action",
      routerKind: "App Router",
      revalidateReason: undefined,
    }
  );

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

test("la ruta de analítica entrega el lote y libera la cola al aceptar PostHog", async () => {
  vi.stubEnv("SUPABASE_URL", "https://database.example.test");
  vi.stubEnv("SUPABASE_SECRET_KEY", "test-service-key");
  vi.stubEnv("ANALYTICS_CRON_SECRET", "test-cron-secret");
  vi.stubEnv("POSTHOG_PROJECT_TOKEN", "phc_test");

  const visits = ["a".repeat(64), "b".repeat(64)];
  const observed: string[] = [];
  const { POST } = await import("@/app/api/analytics/route");
  const fetch = vi.fn((input: URL | string | Request, init?: RequestInit) => {
    const path = new URL(input instanceof Request ? input.url : input).pathname;
    observed.push(path);
    if (path.endsWith("/claim_analytics_events")) {
      const events = [
        { event: "list_shared", list_key: visits[0] },
        { event: "list_shared", list_key: visits[1] },
        { event: "list_first_reservation_confirmed", list_key: visits[0] },
        { event: "reservation_confirmed", list_key: visits[0] },
        { event: "reservation_confirmed", list_key: visits[0] },
      ];
      return Response.json(
        events.map((row) => ({
          ...row,
          id: crypto.randomUUID(),
          occurred_at: "2026-12-14T10:00:00.000Z",
        }))
      );
    }
    if (path === "/batch/") {
      expect(
        JSON.parse(String(init?.body)).batch.map(
          (row: { event: string; distinct_id: string }) => [
            row.event,
            row.distinct_id,
          ]
        )
      ).toEqual([
        ["list_shared", visits[0]],
        ["list_shared", visits[1]],
        ["list_first_reservation_confirmed", visits[0]],
        ["reservation_confirmed", visits[0]],
        ["reservation_confirmed", visits[0]],
      ]);
      return Response.json({ status: "Ok" });
    }
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal("fetch", fetch);
  const response = await POST(
    new Request("https://regalitos.example.test/api/analytics", {
      method: "POST",
      headers: { authorization: "Bearer test-cron-secret" },
    })
  );

  expect(response.status).toBe(204);
  expect(observed).toEqual([
    "/rest/v1/rpc/claim_analytics_events",
    "/batch/",
    "/rest/v1/rpc/finish_analytics_events",
  ]);
});
