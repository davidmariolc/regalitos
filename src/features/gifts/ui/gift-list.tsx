"use client";

import { Check, Heart, Plus, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/button";
import { addDemoGift, readDemoGifts, samples } from "../data/demo";
import type { DemoGift, Gift, GiftPriority } from "../domain/gift";
import { GiftForm } from "./gift-form";

const backgrounds = {
  headphones: "bg-[#e0f4ec]",
  camera: "bg-[#ffebcf]",
  books: "bg-[#e2edff]",
  present: "bg-accent",
};

type GiftCardProps = Gift & {
  illustration: keyof typeof backgrounds;
  priority?: GiftPriority;
  onReservationChange: (message: string) => void;
};

function GiftCard({
  name,
  quantity,
  illustration,
  priority,
  onReservationChange,
}: GiftCardProps) {
  const t = useTranslations("Gifts");
  const home = useTranslations("Home");
  const [reserved, setReserved] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const toggleReservation = useCallback(() => {
    setReserved(!reserved);
    onReservationChange(
      home(reserved ? "undone" : "confirmed", { gift: name })
    );
  }, [home, name, onReservationChange, reserved]);
  return (
    <article className="border-border flex h-full flex-col overflow-hidden rounded-3xl border bg-white shadow-[0_4px_12px_#39224606]">
      <div className={backgrounds[illustration]}>
        <Image
          alt=""
          className="h-44 w-full object-contain lg:h-52"
          height={190}
          src={`/${illustration}.svg`}
          width={320}
        />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h4 className="text-xl font-extrabold wrap-anywhere">{name}</h4>
        <div className="text-muted-foreground mt-3 flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
          {priority ? (
            <span className="flex items-center gap-1.5">
              <Heart
                aria-hidden="true"
                className="fill-primary text-primary size-4"
              />
              {t(priority)}
            </span>
          ) : null}
          <span>{t("units", { count: quantity })}</span>
        </div>
        <div className="mt-auto pt-4">
          <Button
            aria-label={home(reserved ? "undoGift" : "reserveGift", {
              gift: name,
            })}
            className={
              reserved
                ? "bg-[#e1f4eb] text-[#21523f]"
                : "bg-accent text-primary-hover"
            }
            onClick={toggleReservation}
            variant="ghost"
          >
            <motion.span
              animate={{ scale: 1 }}
              className="inline-flex items-center gap-2"
              initial={
                reserved && !prefersReducedMotion ? { scale: 0.92 } : false
              }
              key={String(reserved)}
              transition={{ duration: 0.2 }}
            >
              {reserved ? <Check aria-hidden className="size-5" /> : null}
              {home(reserved ? "undo" : "reserve")}
            </motion.span>
          </Button>
          {reserved ? (
            <span className="mt-2 block text-sm font-bold text-[#21523f]">
              {home("reserved")}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function GiftList() {
  const t = useTranslations("Gifts");
  const home = useTranslations("Home");
  const [announcement, setAnnouncement] = useState("");
  const nextId = useRef(0);
  const [dialogId, setDialogId] = useState<number | null>(null);
  const [added, setAdded] = useState<DemoGift[]>([]);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const gifts = readDemoGifts();
    nextId.current = gifts.reduce((max, gift) => Math.max(max, gift.id), 0);
    setAdded(gifts);
  }, []);

  const changeDialog = useCallback((open: boolean) => {
    if (!open) {
      setDialogId(null);
      return;
    }
    nextId.current += 1;
    setDialogId(nextId.current);
  }, []);

  const add = useCallback(
    async (gift: Gift) => {
      if (dialogId === null) {
        return;
      }
      const saved = await addDemoGift(gift, dialogId);
      setAdded((previous) => [saved, ...previous]);
      setAnnouncement(home("added", { gift: saved.name }));
      setDialogId((current) => (current === dialogId ? null : current));
    },
    [dialogId, home]
  );

  return (
    <section aria-labelledby="demo" className="mt-14 sm:mt-20">
      <h2
        className="text-3xl font-black tracking-tight sm:text-4xl"
        id="demo"
        tabIndex={-1}
      >
        {home("demo")}
      </h2>
      <p className="text-muted-foreground mt-2 max-w-2xl font-semibold">
        {home("demoIntro")}
      </p>
      <div className="border-border mt-5 rounded-[2rem] border bg-[#fff8f2] p-4 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-primary-hover text-sm font-extrabold">
              {t("example")}
            </p>
            <h3 className="text-2xl font-black tracking-tight sm:text-3xl">
              {t("title")}
            </h3>
          </div>
          <Dialog.Root onOpenChange={changeDialog} open={dialogId !== null}>
            <Dialog.Trigger asChild>
              <Button className="px-3 text-sm sm:px-5 sm:text-base">
                <Plus aria-hidden="true" className="size-5" />
                {t("add")}
              </Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="bg-foreground/40 fixed inset-0" />
              <Dialog.Content className="fixed top-1/2 left-1/2 max-h-[90dvh] w-[min(100%-2rem,26rem)] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-3xl bg-white p-6 shadow-xl">
                <Dialog.Title className="pr-10 text-2xl font-black">
                  {t("add")}
                </Dialog.Title>
                <Dialog.Description className="text-muted-foreground mt-2 mb-6">
                  {t("notice")}
                </Dialog.Description>
                <GiftForm onAdd={add} />
                <Dialog.Close asChild>
                  <Button
                    aria-label={t("close")}
                    className="absolute top-3 right-3"
                    size="icon"
                    variant="ghost"
                  >
                    <X aria-hidden="true" />
                  </Button>
                </Dialog.Close>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {added.map((gift) => (
            <motion.li
              animate={{ opacity: 1, y: 0 }}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              key={gift.id}
              transition={{ duration: 0.22 }}
            >
              <GiftCard
                {...gift}
                illustration="present"
                onReservationChange={setAnnouncement}
              />
            </motion.li>
          ))}
          {samples.map((sample) => (
            <li key={sample.name}>
              <GiftCard
                {...sample}
                illustration={sample.name}
                name={t(sample.name)}
                onReservationChange={setAnnouncement}
              />
            </li>
          ))}
        </ul>
        <p className="sr-only" role="status">
          {announcement}
        </p>
      </div>
    </section>
  );
}
