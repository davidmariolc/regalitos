"use client";

import { Gift } from "lucide-react";
import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import type { ChangeEvent } from "react";
import { useCallback, useEffect, useState } from "react";
import { currencies, priorities } from "@/features/gifts/domain/gift";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import type { SharedGift, SharedList } from "../domain/share";
import { filterSharedGifts, unitStates } from "../domain/share";
import { recordGuestVisit } from "../share-actions";

const selectClass =
  "border-border min-h-11 w-full rounded-xl border bg-white px-3 font-normal";

function ReserveButton({ gift }: { gift: SharedGift }) {
  const t = useTranslations("SharedList");
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button
          aria-label={t("reserveGift", { name: gift.name })}
          className="mt-auto self-start"
          disabled={!gift.units?.available}
        >
          {t("reserve")}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="bg-foreground/40 fixed inset-0" />
        <Dialog.Content className="fixed top-1/2 left-1/2 grid w-[min(100%-2rem,24rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-3xl bg-white p-6 shadow-xl">
          <Dialog.Title className="text-xl font-black">
            {t("reserveGift", { name: gift.name })}
          </Dialog.Title>
          <Dialog.Description>{t("reservationsSoon")}</Dialog.Description>
          <Dialog.Close asChild>
            <Button className="justify-self-start" variant="ghost">
              {t("dismiss")}
            </Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function GiftCard({
  gift,
  image,
  reserve,
}: {
  gift: SharedGift;
  image: string | null;
  reserve: boolean;
}) {
  const t = useTranslations("SharedList");
  const gifts = useTranslations("Gifts");
  const format = useFormatter();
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
      {!!reserve && (
        <div className="px-5 pb-5">
          <ReserveButton gift={gift} />
        </div>
      )}
    </article>
  );
}

export function SharedGallery({
  list,
  token,
  path,
}: {
  list: SharedList;
  token: string;
  path: string;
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

  return (
    <section aria-labelledby="shared-gifts" className="mt-7">
      <h2 className="mb-4 text-2xl font-black" id="shared-gifts">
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
                  reserve={list.is_guest && list.status === "active"}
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
    </section>
  );
}
