import { useTranslations } from "next-intl";
import type { ChangeEvent } from "react";
import { useCallback, useId } from "react";
import { Input } from "@/shared/ui/input";
import type { ListDetails } from "../domain/list";
import { covers } from "../domain/list";
import { listPalette, occasions, themes } from "../domain/theme";
import { ListCoverEditor } from "./list-cover-editor";

const control =
  "min-h-12 w-full rounded-xl border border-input bg-white px-3 py-2 font-normal";
interface Props {
  cover?: string;
  coverPending: boolean;
  details: ListDetails;
  id: string;
  locked: boolean;
  onCoverPending: (pending: boolean) => void;
  onEdit: (change: Partial<ListDetails>) => void;
}

export function Personalization({
  cover,
  coverPending,
  details,
  id,
  locked,
  onCoverPending,
  onEdit,
}: Props) {
  const t = useTranslations("Lists");
  const palette = listPalette(details);
  const presetId = useId();
  const change = useCallback(
    (
      event: ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >
    ) => {
      const { name, value } = event.target;
      if (name === "theme") {
        const theme = themes.find((option) => option === value);
        if (theme) {
          onEdit({ theme, theme_accent: null, theme_background: null });
        }
        return;
      }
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
      <fieldset className="border-border grid min-w-0 gap-3 rounded-2xl border p-4">
        <legend className="px-2">{t("theme")}</legend>
        <div className="grid gap-2">
          <label htmlFor={presetId}>{t("preset")}</label>
          <select
            className={control}
            id={presetId}
            name="theme"
            onChange={change}
            value={details.theme}
          >
            <option value="occasion">{t("occasionTheme")}</option>
            {occasions.map((occasion) => (
              <option key={occasion} value={occasion}>
                {t(`occasions.${occasion}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(["accent", "background"] as const).map((color) => (
            <label className="grid gap-2" key={color}>
              {t(color)}
              <Input
                className="h-11 p-1"
                name={`theme_${color}`}
                onChange={change}
                type="color"
                value={palette[color]}
              />
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="border-border grid min-w-0 content-start gap-3 rounded-2xl border p-4">
        <legend className="px-2">{t("coverSection")}</legend>
        <label className="grid gap-2">
          {t("cover")}
          <select
            className={control}
            disabled={!!cover}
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
        <ListCoverEditor
          cover={cover}
          id={id}
          onPendingChange={onCoverPending}
          pending={coverPending}
        />
      </fieldset>
      {(["description", "welcome"] as const).map((field) => (
        <label className="grid gap-2" key={field}>
          {t(field)}
          <textarea
            className={control}
            maxLength={1000}
            name={field}
            onChange={change}
            rows={3}
            value={details[field]}
          />
        </label>
      ))}
    </div>
  );
}
