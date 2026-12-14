import "server-only";

const trailingSlash = /\/$/u;
const projectId = /^\d+$/u;

type Area =
  | "account"
  | "analytics"
  | "home"
  | "lists"
  | "reservation"
  | "shared-list"
  | "mail"
  | "server";

export async function reportError(error: unknown, area: Area) {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) {
    return;
  }
  try {
    const endpoint = new URL(dsn);
    const path = endpoint.pathname.replace(trailingSlash, "");
    const separator = path.lastIndexOf("/");
    const project = path.slice(separator + 1);
    if (
      endpoint.protocol !== "https:" ||
      !endpoint.username ||
      !projectId.test(project)
    ) {
      return;
    }
    const key = endpoint.username;
    endpoint.username = "";
    endpoint.password = "";
    endpoint.pathname = `${path.slice(0, separator)}/api/${project}/envelope/`;
    endpoint.search = new URLSearchParams({ sentry_key: key }).toString();
    endpoint.hash = "";

    // Las excepciones pueden incluir texto del usuario, tokens y URLs.
    const type = error instanceof TypeError ? "TypeError" : "Error";
    const eventId = crypto.randomUUID().replaceAll("-", "");
    const event = {
      event_id: eventId,
      level: "error",
      platform: "javascript",
      timestamp: Date.now() / 1000,
      exception: { values: [{ type, value: `Regalitos: ${area}` }] },
      fingerprint: [area, type],
    };
    await fetch(endpoint, {
      method: "POST",
      body: [
        JSON.stringify({ event_id: eventId }),
        JSON.stringify({ type: "event" }),
        JSON.stringify(event),
      ].join("\n"),
      headers: { "Content-Type": "application/x-sentry-envelope" },
      redirect: "error",
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    // Un fallo del servicio de telemetría no debe afectar la solicitud.
  }
}
