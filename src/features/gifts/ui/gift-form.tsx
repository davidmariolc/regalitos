"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import type { Gift } from "../domain/gift";
import { defaultQuantity, giftSchema } from "../domain/gift";

function GiftField({
  label,
  error,
  ...props
}: ComponentProps<typeof Input> & { label: string; error?: string }) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <label className="font-bold" htmlFor={id}>
        {label}
      </label>
      <Input
        {...props}
        aria-describedby={error ? `${id}-error` : undefined}
        aria-invalid={!!error}
        id={id}
        required
      />
      {error ? (
        <p
          className="text-destructive text-sm font-bold"
          id={`${id}-error`}
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function GiftForm({ onAdd }: { onAdd: (gift: Gift) => Promise<void> }) {
  const t = useTranslations("Gifts");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Gift>({
    resolver: zodResolver(giftSchema),
    defaultValues: { quantity: defaultQuantity },
  });
  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={handleSubmit((gift) => onAdd(gift))}
    >
      <GiftField
        error={errors.name ? t("required") : undefined}
        label={t("name")}
        readOnly={isSubmitting}
        {...register("name")}
      />
      <GiftField
        error={errors.quantity ? t("invalidQuantity") : undefined}
        inputMode="numeric"
        label={t("quantity")}
        min={1}
        readOnly={isSubmitting}
        type="number"
        {...register("quantity", { valueAsNumber: true })}
      />
      <Button disabled={isSubmitting} type="submit">
        {isSubmitting ? (
          <>
            <LoaderCircle
              aria-hidden="true"
              className="size-5 motion-safe:animate-spin"
            />
            {t("pending")}
          </>
        ) : (
          t("submit")
        )}
      </Button>
    </form>
  );
}
