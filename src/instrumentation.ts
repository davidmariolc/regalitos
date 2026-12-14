import type { Instrumentation } from "next";
import { reportError } from "@/features/telemetry/sentry";

const areas = {
  "/[locale]": "home",
  "/[locale]/account": "account",
  "/[locale]/auth/callback": "account",
  "/[locale]/login": "account",
  "/[locale]/lists": "lists",
  "/[locale]/lists/[id]": "lists",
  "/[locale]/lists/[id]/cover/[image]": "lists",
  "/[locale]/lists/saved": "lists",
  "/[locale]/reservation/[purpose]": "reservation",
  "/[locale]/reservation/[purpose]/[code]": "reservation",
  "/[locale]/share/[token]": "shared-list",
  "/[locale]/share/[token]/cover/[image]": "shared-list",
  "/[locale]/share/[token]/image/[gift]": "shared-list",
  "/api/reservation-mail": "mail",
  "/api/analytics": "analytics",
} as const;

export const onRequestError: Instrumentation.onRequestError = async (
  error,
  _request,
  context
) => {
  const path = context.routePath;
  const area = Object.hasOwn(areas, path)
    ? areas[path as keyof typeof areas]
    : "server";
  await reportError(error, area);
};
