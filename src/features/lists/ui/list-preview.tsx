import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import type { ListDetails } from "../domain/list";

export function ListPreview({
  list,
  compact = false,
  primary = false,
}: {
  list: Pick<
    ListDetails,
    "cover" | "occasion" | "event_date" | "name" | "welcome" | "description"
  >;
  compact?: boolean;
  primary?: boolean;
}) {
  const t = useTranslations("Lists");
  const format = useFormatter();
  const Title = primary ? "h1" : "h3";
  return (
    <>
      {list.cover !== "none" && (
        <div className="bg-accent">
          <Image
            alt=""
            className={
              compact
                ? "h-32 w-full object-contain"
                : "h-48 w-full object-contain"
            }
            height={190}
            src={`/${list.cover}.svg`}
            width={320}
          />
        </div>
      )}
      <div className="grid gap-2 p-5 wrap-anywhere">
        <p className="text-primary-hover text-sm font-extrabold">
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
            <p className="text-muted-foreground whitespace-pre-wrap">
              {list.description}
            </p>
          </>
        )}
      </div>
    </>
  );
}
