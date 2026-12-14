"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { confirmReservation, manageReservation } from "../actions";
import type { PersonalReservation } from "../domain";

export function ConfirmReservation({ code }: { code: string }) {
  const t = useTranslations("Reservations");
  const [result, action, pending] = useActionState(
    confirmReservation.bind(null, code),
    ""
  );
  return (
    <>
      <h1 className="text-3xl font-black">{t("confirmHeading")}</h1>
      {result === "confirmed" ||
      result === "expired" ||
      result === "unavailable" ? (
        <p
          className={
            result === "confirmed"
              ? "motion-safe:animate-action-confirmation font-bold"
              : undefined
          }
          role="status"
        >
          {t(result)}
        </p>
      ) : (
        <>
          <p>{t("confirmDescription")}</p>
          <form action={action}>
            <Button disabled={pending} type="submit">
              {t(pending ? "sending" : "confirm")}
            </Button>
          </form>
          {!!result && <p role="alert">{t(result)}</p>}
        </>
      )}
    </>
  );
}

export function ManageReservation({
  code,
  reservation,
  onUpdated,
}: {
  code: string;
  reservation: PersonalReservation;
  onUpdated?: () => Promise<void>;
}) {
  const t = useTranslations("Reservations");
  const [result, action, pending] = useActionState(
    async (previous: string, form: FormData) => {
      const status = await manageReservation(
        code,
        reservation.version,
        previous,
        form
      );
      if (status === "ok" || status === "changed") {
        await onUpdated?.();
      }
      return status;
    },
    ""
  );
  return (
    <>
      <h1 className="text-3xl font-black">{t("manageHeading")}</h1>
      <p className="text-xl font-bold wrap-anywhere">{reservation.gift}</p>
      <p role="status">
        {t(reservation.status, { count: reservation.quantity })}
      </p>
      {!!result && result !== "ok" && <p role="alert">{t(result)}</p>}
      {reservation.status === "reserved" && (
        <form action={action} className="grid gap-3">
          <label className="grid gap-1 font-bold">
            {t("purchasedQuantity")}
            <Input
              aria-describedby="partial-purchase"
              defaultValue={reservation.quantity}
              key={reservation.version}
              max={reservation.quantity}
              min={1}
              name="quantity"
              required
              type="number"
            />
          </label>
          <p className="text-muted-foreground text-sm" id="partial-purchase">
            {t("partialPurchase")}
          </p>
          <Button
            className="justify-self-start"
            disabled={pending}
            name="operation"
            type="submit"
            value="buy"
          >
            {t("buy")}
          </Button>
          <Button
            className="justify-self-start"
            disabled={pending}
            formNoValidate
            name="operation"
            type="submit"
            value="cancel"
            variant="ghost"
          >
            {t("cancel")}
          </Button>
        </form>
      )}
      {reservation.status === "purchased" && (
        <form action={action}>
          <Button
            disabled={pending}
            name="operation"
            type="submit"
            value="undo"
            variant="ghost"
          >
            {t("undo")}
          </Button>
        </form>
      )}
    </>
  );
}
