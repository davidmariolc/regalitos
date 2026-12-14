"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { openPersonalReservation } from "../actions";
import type { PersonalReservation } from "../domain";
import { reservationCode } from "../domain";
import { ConfirmReservation, ManageReservation } from "./personal-reservation";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function OpenReservation({ code }: { code: string }) {
  const t = useTranslations("Reservations");
  const [reservation, setReservation] = useState<PersonalReservation | null>();
  const reload = useCallback(async () => {
    setReservation(await openPersonalReservation(code));
  }, [code]);
  useEffect(() => {
    let active = true;
    openPersonalReservation(code).then(
      (result) => {
        if (active) {
          setReservation(result);
        }
      },
      () => {
        if (active) {
          setReservation(null);
        }
      }
    );
    return () => {
      active = false;
    };
  }, [code]);

  if (reservation === undefined) {
    return <p role="status">{t("sending")}</p>;
  }
  if (reservation === null) {
    return <p role="alert">{t("unavailable")}</p>;
  }
  return (
    <ManageReservation
      code={code}
      onUpdated={reload}
      reservation={reservation}
    />
  );
}

export function ReservationEmailLink({
  purpose,
}: {
  purpose: "confirm" | "manage";
}) {
  const t = useTranslations("Reservations");
  const fragment = useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => null
  );
  if (fragment === null) {
    return <p role="status">{t("sending")}</p>;
  }
  const { data: code } = reservationCode.safeParse(fragment);
  if (!code) {
    return <p role="alert">{t("unavailable")}</p>;
  }
  return purpose === "confirm" ? (
    <ConfirmReservation code={code} key={code} />
  ) : (
    <OpenReservation code={code} key={code} />
  );
}
