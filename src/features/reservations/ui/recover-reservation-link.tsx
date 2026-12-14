"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { recoverReservationLink } from "../actions";

export function RecoverReservationLink({ token }: { token: string }) {
  const t = useTranslations("Reservations");
  const [submitted, action, pending] = useActionState(
    recoverReservationLink.bind(null, token),
    false
  );
  return (
    <details className="border-border mt-5 rounded-2xl border bg-white p-4">
      <summary className="w-fit cursor-pointer font-bold">
        {t("recoveryHeading")}
      </summary>
      {submitted ? (
        <p className="mt-3" role="status">
          {t("recoveryResult")}
        </p>
      ) : (
        <form action={action} className="mt-3 grid max-w-sm gap-3">
          <label className="grid gap-1 font-bold">
            {t("recoveryEmail")}
            <Input
              autoComplete="email"
              maxLength={254}
              name="email"
              required
              type="email"
            />
          </label>
          <Button
            className="justify-self-start"
            disabled={pending}
            type="submit"
          >
            {t(pending ? "sending" : "recoverySubmit")}
          </Button>
        </form>
      )}
    </details>
  );
}
