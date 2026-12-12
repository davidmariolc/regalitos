import { useTranslations } from "next-intl";
import type { ChangeEvent } from "react";
import { useCallback } from "react";
import { Input } from "@/shared/ui/input";
import type { ListDetails } from "../domain/list";
import { covers, occasions } from "../domain/list";

const control =
  "min-h-12 w-full rounded-xl border border-input bg-white px-3 py-2 font-normal";
interface Props {
  details: ListDetails;
  locked: boolean;
  onEdit: (change: Partial<ListDetails>) => void;
}

export function Personalization({ details, locked, onEdit }: Props) {
  const t = useTranslations("Lists");
  const change = useCallback(
    (
      event: ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >
    ) => {
      const { name, value } = event.target;
      onEdit({ [name]: name === "event_date" && !value ? null : value });
    },
    [onEdit]
  );
  return (
    <div className="grid gap-5 font-bold sm:grid-cols-2">
      <label className="grid gap-2 sm:col-span-2">
        {t("name")}
        <Input
          className="font-normal"
          maxLength={120}
          name="name"
          onChange={change}
          required
          value={details.name}
        />
      </label>
      <fieldset className="sm:col-span-2" disabled={locked}>
        <legend>{t("mode")}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(["self", "other"] as const).map((mode) => (
            <label
              className="border-input has-checked:border-primary has-checked:bg-accent flex min-h-12 flex-1 items-center gap-2 rounded-xl border px-3"
              key={mode}
            >
              <input
                checked={details.mode === mode}
                className="accent-primary"
                name="mode"
                onChange={change}
                type="radio"
                value={mode}
              />
              {t(mode)}
            </label>
          ))}
        </div>
        {locked === true && (
          <p className="text-muted-foreground mt-2 text-sm">{t("locked")}</p>
        )}
      </fieldset>
      <label className="grid gap-2">
        {t("occasion")}
        <select
          className={control}
          name="occasion"
          onChange={change}
          value={details.occasion}
        >
          {occasions.map((value) => (
            <option key={value} value={value}>
              {t(`occasions.${value}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="grid min-w-0 gap-2">
        {t("date")}
        <Input
          className="font-normal"
          name="event_date"
          onChange={change}
          type="date"
          value={details.event_date ?? ""}
        />
      </label>
      <label className="grid gap-2 sm:col-span-2">
        {t("cover")}
        <select
          className={control}
          name="cover"
          onChange={change}
          value={details.cover}
        >
          {covers.map((value) => (
            <option key={value} value={value}>
              {t(`covers.${value}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-2">
        {t("description")}
        <textarea
          className={control}
          maxLength={1000}
          name="description"
          onChange={change}
          rows={3}
          value={details.description}
        />
      </label>
      <label className="grid gap-2">
        {t("welcome")}
        <textarea
          className={control}
          maxLength={1000}
          name="welcome"
          onChange={change}
          rows={3}
          value={details.welcome}
        />
      </label>
    </div>
  );
}
