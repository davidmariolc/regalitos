"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import type { Gift } from "../domain/gift";
import { giftSchema } from "../domain/gift";

export function GiftForm({ onAdd }: { onAdd: (gift: Gift) => Promise<void> }) {
  const t = useTranslations("Gifts");
  const id = useId();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Gift>({
    resolver: zodResolver(giftSchema),
    defaultValues: { quantity: 1 },
  });
  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={handleSubmit((gift) => onAdd(gift))}
    >
      <div className="grid gap-2">
        <label className="font-bold" htmlFor={id}>
          {t("name")}
        </label>
        <Input
          id={id}
          readOnly={isSubmitting}
          required
          {...register("name")}
          aria-describedby={errors.name ? `${id}-error` : undefined}
          aria-invalid={!!errors.name}
        />
        {!!errors.name && (
          <p
            className="text-destructive text-sm font-bold"
            id={`${id}-error`}
            role="alert"
          >
            {t("required")}
          </p>
        )}
      </div>
      <div className="grid gap-2">
        <label className="font-bold" htmlFor={`${id}-quantity`}>
          {t("quantity")}
        </label>
        <Input
          id={`${id}-quantity`}
          inputMode="numeric"
          min={1}
          readOnly={isSubmitting}
          required
          type="number"
          {...register("quantity", { valueAsNumber: true })}
          aria-describedby={
            errors.quantity ? `${id}-quantity-error` : undefined
          }
          aria-invalid={!!errors.quantity}
        />
        {!!errors.quantity && (
          <p
            className="text-destructive text-sm font-bold"
            id={`${id}-quantity-error`}
            role="alert"
          >
            {t("invalidQuantity")}
          </p>
        )}
      </div>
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
