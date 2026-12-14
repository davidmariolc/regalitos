"use client";
import { ArrowLeft, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import type { MouseEvent, ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import type { SavedGift } from "@/features/gifts/domain/gift";
import { CreatorGifts } from "@/features/gifts/ui/creator-gifts";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/shared/ui/button";
import type { GiftList } from "../domain/list";
import { steps } from "../domain/list";
import { ListActions } from "./list-actions";
import { ListPreview } from "./list-preview";
import { Personalization } from "./personalization";
import { SharePanel } from "./share-panel";
import { useAutosave } from "./use-autosave";

export function ListEditor({
  list,
  gifts,
  site,
  cover,
  children,
}: {
  list: GiftList;
  gifts: SavedGift[];
  site: string | undefined;
  cover?: string;
  children?: ReactNode;
}) {
  const t = useTranslations("Lists");
  const { details, edit, state } = useAutosave(list);
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [coverPending, setCoverPending] = useState(false);
  useEffect(() => {
    if (leaving && state === "saved" && !coverPending) {
      router.push("/lists");
    }
  }, [leaving, state, router, coverPending]);
  const back = useCallback(
    (event: { preventDefault: () => void }) => {
      if (coverPending) {
        event.preventDefault();
        return;
      }
      if (state === "saving") {
        event.preventDefault();
        setLeaving(true);
      }
    },
    [state, coverPending]
  );
  const retry = useCallback(() => {
    edit({});
  }, [edit]);
  const selectStep = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const step = steps.find((value) => value === event.currentTarget.value);
      if (step) {
        edit({ step });
      }
    },
    [edit]
  );
  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          aria-disabled={coverPending}
          className="inline-flex min-h-11 items-center gap-2 font-extrabold hover:underline"
          href="/lists"
          onNavigate={back}
          prefetch={false}
        >
          <ArrowLeft aria-hidden className="size-4" />
          {t("title")}
        </Link>
        <div
          className="text-muted-foreground flex items-center gap-2 text-sm font-bold"
          role="status"
        >
          {state === "saved" && <Check aria-hidden className="size-4" />}
          {t(state)}
          {state === "failed" && (
            <Button onClick={retry} variant="ghost">
              {t("retry")}
            </Button>
          )}
        </div>
      </div>
      <div className="border-border mt-3 rounded-[2rem] border bg-white p-5 shadow-sm sm:p-8">
        <p className="text-primary-hover text-sm font-extrabold">
          {t(`status.${list.status}`)}
        </p>
        <h1 className="mt-1 text-3xl font-black wrap-anywhere">
          {details.name.trim() || t("untitled")}
        </h1>
        <div className="bg-background my-6 grid grid-cols-3 gap-1 rounded-2xl p-1">
          {steps.map((step) => (
            <button
              aria-current={details.step === step ? "step" : undefined}
              className="hover:bg-accent aria-current:bg-accent aria-current:text-primary-hover min-h-12 cursor-pointer rounded-xl px-1 text-sm font-extrabold sm:text-base"
              disabled={coverPending}
              key={step}
              onClick={selectStep}
              type="button"
              value={step}
            >
              {t(step)}
            </button>
          ))}
        </div>
        <h2 className="sr-only">{t(details.step)}</h2>
        {details.step === "customize" && (
          <Personalization
            cover={cover}
            coverPending={coverPending}
            details={details}
            id={list.id}
            locked={list.mode_locked}
            onCoverPending={setCoverPending}
            onEdit={edit}
          />
        )}
        {details.step === "gifts" && (
          <CreatorGifts gifts={gifts} list={list.id} />
        )}
        {details.step === "preview" && (
          <div className="border-border overflow-hidden rounded-3xl border">
            <ListPreview cover={cover} list={details} />
            <CreatorGifts gifts={gifts} list={list.id} preview />
          </div>
        )}
        {details.step === "preview" &&
          (list.status === "active" || list.status === "closed") && (
            <SharePanel
              disabled={state !== "saved"}
              id={list.id}
              locked={list.mode_locked}
              mode={details.mode}
              name={details.name}
              site={site}
              token={list.share_token}
            />
          )}
        {children}
        <ListActions
          details={details}
          hasUnsavedChanges={state !== "saved" || coverPending}
          list={list}
        />
      </div>
    </div>
  );
}
