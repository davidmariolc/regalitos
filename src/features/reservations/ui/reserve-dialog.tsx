"use client";

import { useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import type { ChangeEvent } from "react";
import { useActionState, useCallback, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { requestReservation } from "../actions";

export function ReserveDialog({
  gift,
  token,
  onClose,
  onCloseAutoFocus,
}: {
  gift: { id: string; name: string; available: number };
  token: string;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const t = useTranslations("Reservations");
  const shared = useTranslations("SharedList");
  const [result, action, pending] = useActionState(
    requestReservation.bind(null, token, gift.id),
    ""
  );
  const [details, setDetails] = useState({
    name: "",
    email: "",
    quantity: "1",
  });
  const change = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.currentTarget;
    setDetails((previous) => ({ ...previous, [name]: value }));
  }, []);
  return (
    <Dialog.Root onOpenChange={onClose} open>
      <Dialog.Portal>
        <Dialog.Overlay className="bg-foreground/40 fixed inset-0 z-20" />
        <Dialog.Content
          className="fixed top-1/2 left-1/2 z-20 grid max-h-[calc(100dvh-2rem)] w-[min(100%-2rem,26rem)] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-3xl bg-white p-6 shadow-xl"
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <Dialog.Title className="text-xl font-black">
            {shared("reserveGift", { name: gift.name })}
          </Dialog.Title>
          <Dialog.Description>
            {t(result === "pending" ? "pending" : "requestDescription")}
          </Dialog.Description>
          {result === "pending" ? (
            <p
              className="motion-safe:animate-action-confirmation font-bold"
              role="status"
            >
              {t("checkInbox")}
            </p>
          ) : (
            <form action={action} className="grid gap-3">
              <label className="grid gap-1 font-bold">
                {t("guestName")}
                <Input
                  autoComplete="name"
                  maxLength={120}
                  name="name"
                  onChange={change}
                  required
                  value={details.name}
                />
              </label>
              <label className="grid gap-1 font-bold">
                {t("email")}
                <Input
                  autoComplete="email"
                  maxLength={254}
                  name="email"
                  onChange={change}
                  required
                  type="email"
                  value={details.email}
                />
              </label>
              <label className="grid gap-1 font-bold">
                {t("quantity")}
                <Input
                  max={gift.available}
                  min={1}
                  name="quantity"
                  onChange={change}
                  required
                  type="number"
                  value={details.quantity}
                />
              </label>
              {(result || gift.available === 0) && (
                <p role="alert">{t(result || "unavailable")}</p>
              )}
              <Button
                className="justify-self-start"
                disabled={pending || gift.available === 0}
                type="submit"
              >
                {t(pending ? "sending" : "submit")}
              </Button>
            </form>
          )}
          <Dialog.Close asChild>
            <Button className="justify-self-start" variant="ghost">
              {shared("dismiss")}
            </Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
