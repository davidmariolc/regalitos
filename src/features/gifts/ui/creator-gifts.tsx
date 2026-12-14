"use client";
import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import type { MouseEvent } from "react";
import { useCallback, useState } from "react";
import { Button } from "@/shared/ui/button";
import { deleteGift } from "../actions";
import type { SavedGift } from "../domain/gift";
import { GiftEditor } from "./gift-editor";

function GiftSummary({ gift }: { gift: SavedGift }) {
  const t = useTranslations("Gifts");
  const format = useFormatter();
  return (
    <div className="flex items-start gap-3">
      {!!gift.image && (
        <Image
          alt=""
          className="size-20 rounded-xl object-cover"
          height={80}
          src={gift.image}
          unoptimized
          width={80}
        />
      )}
      <div className="grid min-w-0 gap-1 wrap-anywhere">
        <h3 className="text-lg font-black">{gift.name}</h3>
        <p>
          {t("units", { count: gift.quantity })}
          {gift.price !== null &&
            ` · ${format.number(gift.price, { style: "currency", currency: gift.currency })}`}
        </p>
        {!!gift.priority && (
          <strong className="text-primary-hover">{t(gift.priority)}</strong>
        )}
        {!!gift.description && (
          <p className="whitespace-pre-wrap">{gift.description}</p>
        )}
        {!!gift.link && (
          <a
            className="underline"
            href={gift.link}
            rel="noreferrer"
            target="_blank"
          >
            {t("link")}
          </a>
        )}
      </div>
    </div>
  );
}

export function CreatorGifts({
  list,
  gifts,
  preview = false,
}: {
  list: string;
  gifts: SavedGift[];
  preview?: boolean;
}) {
  const t = useTranslations("Gifts");
  const [editing, setEditing] = useState<SavedGift | "new">();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [added, setAdded] = useState(false);
  const close = useCallback(() => setEditing(undefined), []);
  const add = useCallback(() => {
    setAdded(false);
    setEditing("new");
  }, []);
  const announceAddition = useCallback(() => setAdded(true), []);
  const edit = useCallback(
    (event: MouseEvent<HTMLButtonElement>) =>
      setEditing(gifts.find((gift) => gift.id === event.currentTarget.value)),
    [gifts]
  );
  const remove = useCallback(
    async (event: MouseEvent<HTMLButtonElement>) => {
      setBusy(true);
      setFailed(
        !(await deleteGift(list, event.currentTarget.value).catch(() => false))
      );
      setBusy(false);
    },
    [list]
  );
  if (editing) {
    return (
      <GiftEditor
        close={close}
        gift={editing === "new" ? undefined : editing}
        list={list}
        onAdded={announceAddition}
      />
    );
  }
  return (
    <div className={preview ? "px-5" : "grid gap-3"}>
      {!preview &&
        (gifts.length >= 100 ? (
          <p>{t("limit")}</p>
        ) : (
          <Button disabled={busy} onClick={add}>
            {t("add")}
          </Button>
        ))}
      {added && !preview ? (
        <p
          className="motion-safe:animate-action-confirmation font-bold"
          role="status"
        >
          {t("added")}
        </p>
      ) : null}
      {!!failed && <p role="alert">{t("error")}</p>}
      {gifts.map((gift) => (
        <article className="border-border border-t py-4" key={gift.id}>
          <GiftSummary gift={gift} />
          {!preview && (
            <div className="mt-2 flex flex-wrap">
              <Button
                disabled={busy}
                onClick={edit}
                value={gift.id}
                variant="ghost"
              >
                {t("edit")}
              </Button>
              <Button
                disabled={busy}
                onClick={remove}
                value={gift.id}
                variant="ghost"
              >
                {t("delete")}
              </Button>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
