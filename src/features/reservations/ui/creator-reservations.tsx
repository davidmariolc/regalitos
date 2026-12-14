"use client";

import { useTranslations } from "next-intl";
import type { CreatorReservations } from "../domain";
import type { RealtimeSettings } from "./use-reservation-updates";
import { useReservationUpdates } from "./use-reservation-updates";

export function CreatorReservationSummary({
  reservations,
  realtime,
  token,
}: {
  reservations: CreatorReservations;
  realtime: RealtimeSettings | null;
  token: string | null;
}) {
  const t = useTranslations("Reservations");
  useReservationUpdates({ enabled: true, token, realtime });

  return (
    <section
      aria-labelledby="creator-reservations"
      className="border-border mt-6 rounded-2xl border p-4"
    >
      <h2 className="mb-2 text-lg font-black" id="creator-reservations">
        {t("creatorHeading")}
      </h2>
      {reservations.length ? (
        <ul className="divide-border divide-y">
          {reservations.map(({ id, gift, name, quantity, status }) => (
            <li
              className="grid gap-1 py-2 wrap-anywhere sm:grid-cols-3"
              key={id}
            >
              <span className="font-bold">{gift}</span>
              <span>{name}</span>
              <span>{t(status, { count: quantity })}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p>{t("creatorEmpty")}</p>
      )}
    </section>
  );
}
