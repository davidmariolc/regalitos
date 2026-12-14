import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import type { ListDetails } from "../domain/list";
import { listPalette, textColor } from "../domain/theme";

export function ListPreview({
  list,
  cover,
  compact = false,
  primary = false,
}: {
  list: Pick<
    ListDetails,
    | "cover"
    | "occasion"
    | "event_date"
    | "name"
    | "welcome"
    | "description"
    | "theme"
    | "theme_accent"
    | "theme_background"
  >;
  cover?: string;
  compact?: boolean;
  primary?: boolean;
}) {
  const t = useTranslations("Lists");
  const format = useFormatter();
  const palette = listPalette(list);
  const coverSrc =
    cover ?? (list.cover === "none" ? null : `/${list.cover}.svg`);
  const Title = primary ? "h1" : "h3";
  return (
    <div
      className="h-full border-t-8"
      style={{
        backgroundColor: palette.background,
        borderColor: palette.accent,
        color: textColor(palette.background),
      }}
    >
      {!!coverSrc && (
        <div>
          <Image
            alt=""
            className={`${compact ? "h-32" : "h-48 sm:h-64"} w-full ${cover ? "object-cover" : "object-contain"}`}
            height={190}
            src={coverSrc}
            unoptimized={!!cover}
            width={320}
          />
        </div>
      )}
      <div className="grid gap-2 p-5 wrap-anywhere">
        <p className="text-sm font-extrabold">
          {t(`occasions.${list.occasion}`)}
          {list.event_date !== null &&
            ` · ${format.dateTime(new Date(list.event_date), { dateStyle: "medium", timeZone: "UTC" })}`}
        </p>
        <Title
          className={primary ? "text-4xl font-black" : "text-2xl font-black"}
        >
          {list.name.trim() || t("untitled")}
        </Title>
        {!compact && (
          <>
            <p className="font-semibold whitespace-pre-wrap">{list.welcome}</p>
            <p className="whitespace-pre-wrap">{list.description}</p>
          </>
        )}
      </div>
    </div>
  );
}
