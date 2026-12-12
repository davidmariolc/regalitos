"use client";
import Image from "next/image";
import { useTranslations } from "next-intl";
import type { ChangeEvent, FormEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { saveGift, suggestGift } from "../actions";
import type { SavedGift } from "../domain/gift";
import {
  currencies,
  defaultQuantity,
  maxImageBytes,
  priorities,
} from "../domain/gift";

// Dejar margen para el formulario dentro del límite de petición de Vercel.
// El servidor vuelve a decodificar y validar la imagen recibida.
async function prepareUpload(file: File) {
  if (file.size <= 4_000_000) {
    return file;
  }
  if (
    file.size > maxImageBytes ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  ) {
    return null;
  }
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) {
      return null;
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92)
    );
  } finally {
    image.close();
  }
}
const selectStyle = "border-input block h-12 w-full rounded-xl border px-3";
type Notice =
  | NonNullable<Awaited<ReturnType<typeof saveGift>>>
  | "review"
  | "fallback";

export function GiftEditor({
  gift,
  list,
  close,
}: {
  gift?: SavedGift;
  list: string;
  close: () => void;
}) {
  const t = useTranslations("Gifts");
  const { register, setValue, getValues } = useForm({
    defaultValues: {
      name: gift?.name ?? "",
      link: gift?.link ?? "",
      price: gift?.price?.toString() ?? "",
      currency: String(gift?.currency ?? "PEN"),
    },
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>();
  const [photo, setPhoto] = useState<File | null>();
  const [src, setSrc] = useState(gift?.image);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!photo) {
      setSrc(photo === null ? undefined : gift?.image);
      return;
    }
    const url = URL.createObjectURL(photo);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [photo, gift?.image]);

  const choose = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && file.size > maxImageBytes) {
      event.target.value = "";
      setNotice("badImage");
      return;
    }
    if (file) {
      setPhoto(file);
      setNotice(undefined);
    }
  }, []);
  const remove = useCallback(() => {
    if (input.current) {
      input.current.value = "";
    }
    setPhoto(null);
    setNotice(undefined);
  }, []);
  const suggest = useCallback(async () => {
    setBusy(true);
    const result = await suggestGift(list, getValues("link")).catch(() => null);
    if (result?.name) {
      setValue("name", result.name);
    }
    if (result?.price !== undefined && result.currency) {
      setValue("price", String(result.price));
      setValue("currency", result.currency);
    }
    if (result?.photo) {
      remove();
      setPhoto(new File([result.photo], "gift.webp", { type: "image/webp" }));
    }
    setNotice(result ? "review" : "fallback");
    setBusy(false);
  }, [list, getValues, setValue, remove]);
  const submit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      setBusy(true);
      if (photo) {
        const upload = await prepareUpload(photo).catch(() => null);
        if (!upload) {
          setBusy(false);
          setNotice("badImage");
          return;
        }
        form.set("photo", upload);
      }
      if (photo === null) {
        form.set("remove", "true");
      }
      const error = await saveGift(list, gift?.id ?? null, form).catch(
        () => "error" as const
      );
      setBusy(false);
      if (error) {
        setNotice(error);
      } else {
        close();
      }
    },
    [list, gift, photo, close]
  );
  return (
    <form onSubmit={submit}>
      <fieldset className="grid min-w-0 gap-4 font-bold" disabled={busy}>
        <div className="flex items-end gap-2">
          <label className="min-w-0 flex-1">
            {t("link")}
            <Input maxLength={4096} type="url" {...register("link")} />
          </label>
          <Button onClick={suggest} variant="ghost">
            {t("fetch")}
          </Button>
        </div>
        {!!notice && (
          <p className="text-primary-hover" role="status">
            {t(notice)}
          </p>
        )}
        <label>
          {t("name")}
          <Input maxLength={250} required {...register("name")} />
        </label>
        <label>
          {t("description")}
          <textarea
            className="border-input block w-full rounded-xl border p-3"
            defaultValue={gift?.description}
            maxLength={2000}
            name="description"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label>
            {t("quantity")}
            <Input
              defaultValue={gift?.quantity ?? defaultQuantity}
              max={2_147_483_647}
              min={1}
              name="quantity"
              required
              type="number"
            />
          </label>
          <label>
            {t("priority")}
            <select
              className={selectStyle}
              defaultValue={gift?.priority ?? ""}
              name="priority"
            >
              <option value="">—</option>
              {priorities.map((p) => (
                <option key={p} value={p}>
                  {t(p)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("price")}
            <Input
              max="9999999999.99"
              min="0"
              step="0.01"
              type="number"
              {...register("price")}
            />
          </label>
          <label>
            {t("currency")}
            <select className={selectStyle} {...register("currency")}>
              {currencies.options.map((code) => (
                <option key={code}>{code}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          {t("photo")}
          <Input
            accept="image/png,image/jpeg,image/webp"
            className="py-2"
            onChange={choose}
            ref={input}
            type="file"
          />
        </label>
        {!!(src || photo) && (
          <div className="flex items-center gap-2">
            {!!src && (
              <Image
                alt=""
                className="rounded-xl"
                height={96}
                src={src}
                unoptimized
                width={96}
              />
            )}
            <Button onClick={remove} variant="ghost">
              {t("remove")}
            </Button>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{t(busy ? "busy" : "save")}</Button>
          <Button onClick={close} variant="ghost">
            {t("cancel")}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
