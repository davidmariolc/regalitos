"use client";

import { Gift } from "lucide-react";
import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import type { ChangeEvent, MouseEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { currencies, priorities } from "@/features/gifts/domain/gift";
import { RecoverReservationLink } from "@/features/reservations/ui/recover-reservation-link";
import { ReserveDialog } from "@/features/reservations/ui/reserve-dialog";
import type { RealtimeSettings } from "@/features/reservations/ui/use-reservation-updates";
import { useReservationUpdates } from "@/features/reservations/ui/use-reservation-updates";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import type { SharedGift, SharedList } from "../domain/share";
import { filterSharedGifts, unitStates } from "../domain/share";
import { recordGuestVisit } from "../share-actions";

const selectClass =
  "border-border min-h-11 w-full rounded-xl border bg-white px-3 font-normal";

function GiftCard({
  gift,
  image,
  onReserve,
}: {
  gift: SharedGift;
  image: string | null;
  onReserve?: (gift: SharedGift, trigger: HTMLButtonElement) => void;
}) {
  const t = useTranslations("SharedList");
  const gifts = useTranslations("Gifts");
  const format = useFormatter();
  const reserve = useCallback(
    (event: MouseEvent<HTMLButtonElement>) =>
      onReserve?.(gift, event.currentTarget),
    [gift, onReserve]
  );
  return (
    <article className="border-border flex h-full flex-col overflow-hidden rounded-3xl border bg-white shadow-sm">
      {image ? (
        <Image
          alt=""
          className="h-44 w-full object-cover"
          height={176}
          src={image}
          unoptimized
          width={320}
        />
      ) : (
        <div className="bg-accent text-primary grid h-44 place-items-center">
          <Gift aria-hidden className="size-11" />
        </div>
      )}
      <div className="grid flex-1 content-start gap-3 p-5 wrap-anywhere">
        <div>
          <h3 className="text-xl font-black">{gift.name}</h3>
          <p className="text-muted-foreground font-bold">
            {gift.price === null
              ? t("noPrice")
              : format.number(gift.price, {
                  style: "currency",
                  currency: gift.currency,
                  currencyDisplay: "code",
                })}
          </p>
        </div>
        {!!gift.priority && (
          <span className="text-primary-hover font-extrabold">
            {gifts(gift.priority)}
          </span>
        )}
        {!!gift.description && (
          <p className="whitespace-pre-wrap">{gift.description}</p>
        )}
        {!!gift.units && (
          <dl className="grid grid-cols-3 gap-1 text-center">
            {unitStates.map((state) => (
              <div className="bg-background rounded-lg px-1 py-2" key={state}>
                <dt className="text-muted-foreground text-xs font-bold">
                  {t(state)}
                </dt>
                <dd className="text-lg font-black">{gift.units?.[state]}</dd>
              </div>
            ))}
          </dl>
        )}
        {!!gift.link && (
          <a
            className="w-fit font-bold underline"
            href={gift.link}
            rel="noreferrer"
            target="_blank"
          >
            {gifts("link")}
          </a>
        )}
      </div>
      {!!onReserve && (
        <div className="px-5 pb-5">
          <Button
            aria-label={t("reserveGift", { name: gift.name })}
            disabled={!gift.units?.available}
            onClick={reserve}
          >
            {t("reserve")}
          </Button>
        </div>
      )}
    </article>
  );
}

export function SharedGallery({
  list,
  token,
  path,
  realtime,
}: {
  list: SharedList;
  token: string;
  path: string;
  realtime: RealtimeSettings | null;
}) {
  const t = useTranslations("SharedList");
  const gifts = useTranslations("Gifts");
  const [filters, setFilters] = useState({
    status: "",
    budget: "",
    currency: "",
    priority: "",
  });
  const { status, budget, currency, priority } = filters;
  const [selected, setSelected] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const selectGift = useCallback(
    (gift: SharedGift, button: HTMLButtonElement) => {
      if (gift.units?.available) {
        trigger.current = button;
        setSelected({ id: gift.id, name: gift.name });
      }
    },
    []
  );
  const closeReservation = useCallback(() => setSelected(null), []);
  const restoreFocus = useCallback((event: Event) => {
    event.preventDefault();
    if (trigger.current?.isConnected && !trigger.current.disabled) {
      trigger.current.focus();
    } else {
      heading.current?.focus();
    }
  }, []);
  useReservationUpdates({
    enabled: list.show_availability ?? false,
    token,
    realtime,
    nextExpiry: list.next_expiry,
  });
  const changeFilter = useCallback(
    (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const { name, value } = event.currentTarget;
      setFilters((previous) => ({ ...previous, [name]: value }));
    },
    []
  );

  useEffect(() => {
    const content = document.querySelector<HTMLElement>("#shared-list-content");
    function hide(event: PageTransitionEvent) {
      if (event.persisted && content) {
        content.hidden = true;
      }
    }
    function revalidate(event: PageTransitionEvent) {
      if (event.persisted) {
        window.location.reload();
      }
    }
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", revalidate);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", revalidate);
    };
  }, []);

  useEffect(() => {
    if (!list.is_guest) {
      return;
    }
    function visit() {
      if (document.visibilityState === "visible") {
        document.removeEventListener("visibilitychange", visit);
        recordGuestVisit(token).catch(() => undefined);
      }
    }
    document.addEventListener("visibilitychange", visit);
    visit();
    return () => document.removeEventListener("visibilitychange", visit);
  }, [list.is_guest, token]);

  const results = filterSharedGifts(list.gifts, filters);
  const selectedAvailability =
    list.gifts.find((gift) => gift.id === selected?.id)?.units?.available ?? 0;

  return (
    <section aria-labelledby="shared-gifts" className="mt-7">
      <h2
        className="mb-4 text-2xl font-black"
        id="shared-gifts"
        ref={heading}
        tabIndex={-1}
      >
        {gifts("heading")}
      </h2>
      {list.status === "closed" && (
        <p className="bg-accent mb-4 rounded-2xl p-4 font-bold">
          {t("closed")}
        </p>
      )}
      {list.gifts.length > 0 && (
        <fieldset className="border-border mb-5 grid gap-3 rounded-3xl border bg-white px-4 pt-2 pb-4 sm:grid-cols-2 lg:grid-cols-4">
          <legend className="px-2 font-black">{t("filters")}</legend>
          {list.gifts.some((gift) => gift.units !== null) && (
            <label className="grid gap-1 font-bold">
              {t("availability")}
              <select
                className={selectClass}
                name="status"
                onChange={changeFilter}
                value={status}
              >
                <option value="">{t("all")}</option>
                {unitStates.map((state) => (
                  <option key={state} value={state}>
                    {t(state)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="grid gap-1 font-bold">
            {t("budget")}
            <Input
              aria-describedby="budget-currency"
              min="0"
              name="budget"
              onChange={changeFilter}
              step="0.01"
              type="number"
              value={budget}
            />
          </label>
          <label className="grid gap-1 font-bold">
            {gifts("currency")}
            <select
              className={selectClass}
              name="currency"
              onChange={changeFilter}
              value={currency}
            >
              <option value="">{t("all")}</option>
              {currencies.options.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 font-bold">
            {gifts("priority")}
            <select
              className={selectClass}
              name="priority"
              onChange={changeFilter}
              value={priority}
            >
              <option value="">{t("all")}</option>
              {priorities.map((level) => (
                <option key={level} value={level}>
                  {gifts(level)}
                </option>
              ))}
            </select>
          </label>
          <p
            className="text-muted-foreground text-sm sm:col-span-full"
            hidden={!!currency}
            id="budget-currency"
          >
            {t("budgetCurrency")}
          </p>
        </fieldset>
      )}
      <div>
        {results.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((gift) => (
              <li className="min-w-0" key={gift.id}>
                <GiftCard
                  gift={gift}
                  image={gift.has_image ? `${path}/image/${gift.id}` : null}
                  onReserve={
                    list.is_guest && list.status === "active"
                      ? selectGift
                      : undefined
                  }
                />
              </li>
            ))}
          </ul>
        ) : (
          <p
            className="border-border rounded-3xl border bg-white p-5 font-bold"
            role="status"
          >
            {t(list.gifts.length ? "noMatches" : "empty")}
          </p>
        )}
      </div>
      {!!list.is_guest && <RecoverReservationLink token={token} />}
      {!!selected && (
        <ReserveDialog
          gift={{ ...selected, available: selectedAvailability }}
          onClose={closeReservation}
          onCloseAutoFocus={restoreFocus}
          token={token}
        />
      )}
    </section>
  );
}
