"use client";

import { Heart, Info, Plus, Sparkles, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/button";
import {
  addDemoGift,
  readDemoGifts,
  samples,
  saveDemoGifts,
} from "../data/demo";
import type { Gift, GiftPriority } from "../domain/gift";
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
};

function GiftCard({ name, quantity, illustration, priority }: GiftCardProps) {
  const t = useTranslations("Gifts");
  return (
    <article className="border-border h-full overflow-hidden rounded-3xl border bg-white shadow-[0_4px_12px_#39224606]">
      <div className={backgrounds[illustration]}>
        <Image
          alt=""
          className="h-44 w-full object-contain lg:h-52"
          height={190}
          src={`/${illustration}.svg`}
          width={320}
        />
      </div>
      <div className="p-5">
        <h3 className="text-xl font-extrabold wrap-anywhere">{name}</h3>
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
      </div>
    </article>
  );
}

export function GiftList() {
  const t = useTranslations("Gifts");
  const nextId = useRef(0);
  const [dialogId, setDialogId] = useState<number | null>(null);
  const [added, setAdded] = useState<(Gift & { id: number })[]>([]);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const gifts = readDemoGifts();
    nextId.current = gifts.reduce((max, gift) => Math.max(max, gift.id), 0);
    setAdded(gifts);
  }, []);

  useEffect(() => {
    if (added.length) {
      saveDemoGifts(added);
    }
  }, [added]);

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
      setDialogId((current) => (current === dialogId ? null : current));
    },
    [dialogId]
  );

  return (
    <>
      <div className="bg-accent flex flex-col items-center justify-between overflow-hidden rounded-[2rem] px-6 pt-7 text-center sm:flex-row sm:pt-0 sm:pr-2 sm:pl-10 sm:text-left lg:pl-14">
        <div className="sm:py-9">
          <p className="text-primary-hover inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 text-sm font-extrabold">
            <Sparkles aria-hidden="true" className="size-4" />
            {t("example")}
          </p>
          <h1 className="mt-4 text-4xl font-black tracking-tight lg:text-6xl">
            {t("title")}
          </h1>
          <p className="mt-3 text-base font-semibold md:text-lg">
            {t("intro")}
          </p>
        </div>
        <Image
          alt=""
          className="h-36 w-full object-contain sm:h-auto sm:w-[43%]"
          height={264}
          loading="eager"
          src="/birthday.svg"
          width={440}
        />
      </div>
      <section aria-labelledby="gifts" className="mt-8 sm:mt-10">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2
            className="flex items-center gap-2 text-2xl font-black tracking-tight sm:text-3xl"
            id="gifts"
          >
            {t("heading")}
            <span
              aria-live="polite"
              className="bg-accent text-primary-hover min-w-8 rounded-full px-2 text-center text-base leading-8"
            >
              {samples.length + added.length}
            </span>
          </h2>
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
              <GiftCard {...gift} illustration="present" />
            </motion.li>
          ))}
          {samples.map((sample) => (
            <li key={sample.name}>
              <GiftCard
                {...sample}
                illustration={sample.name}
                name={t(sample.name)}
              />
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground mt-7 flex items-center justify-center gap-2 text-sm font-semibold">
          <Info aria-hidden="true" className="size-4 shrink-0" />
          {t("notice")}
        </p>
      </section>
    </>
  );
}
