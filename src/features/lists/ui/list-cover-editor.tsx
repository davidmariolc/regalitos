"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import type { FormEvent } from "react";
import { useCallback, useState } from "react";
import { prepareImageUpload } from "@/features/gifts/ui/prepare-image-upload";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { saveListCover } from "../cover-actions";

export function ListCoverEditor({
  id,
  cover,
  pending,
  onPendingChange,
}: {
  id: string;
  cover?: string;
  pending: boolean;
  onPendingChange: (pending: boolean) => void;
}) {
  const t = useTranslations("Lists");
  const gifts = useTranslations("Gifts");
  const [error, setError] = useState<"badImage" | "imageUploadFailed" | null>(
    null
  );

  const submit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      const { submitter } = event.nativeEvent as SubmitEvent;
      const values = new FormData(form, submitter);
      onPendingChange(true);
      setError(null);
      const file = values.get("cover");
      if (values.has("remove")) {
        values.delete("cover");
      } else {
        const prepared =
          file instanceof File
            ? await prepareImageUpload(file).catch(() => null)
            : null;
        if (!prepared?.size) {
          setError("badImage");
          onPendingChange(false);
          return;
        }
        values.set("cover", prepared);
      }
      const result = await saveListCover(id, values).catch(
        () => "imageUploadFailed" as const
      );
      setError(result);
      onPendingChange(false);
      if (!result) {
        form.reset();
      }
    },
    [id, onPendingChange]
  );

  return (
    <form onSubmit={submit}>
      <fieldset className="grid min-w-0 gap-2" disabled={pending}>
        {!!cover && (
          <Image
            alt=""
            className="h-24 w-40 rounded-xl object-cover"
            height={96}
            src={cover}
            unoptimized
            width={160}
          />
        )}
        <label className="grid min-w-0 gap-2">
          {t("customCover")}
          <Input
            accept="image/jpeg,image/png,image/webp"
            className="py-2"
            name="cover"
            type="file"
          />
        </label>
        {!!error && (
          <p className="text-destructive" role="alert">
            {gifts(error)}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{t(pending ? "saving" : "uploadCover")}</Button>
          {!!cover && (
            <Button name="remove" type="submit" value="true" variant="ghost">
              {t("removeCover")}
            </Button>
          )}
        </div>
      </fieldset>
    </form>
  );
}
