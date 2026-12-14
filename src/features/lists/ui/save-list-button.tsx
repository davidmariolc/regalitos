"use client";

import { Bookmark, BookmarkMinus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button } from "@/shared/ui/button";
import { updateSavedList } from "../saved-actions";

export function SaveListButton({
  token,
  saved,
}: {
  token: string;
  saved: boolean;
}) {
  const t = useTranslations("SavedLists");
  const [error, action, pending] = useActionState(
    async () => !(await updateSavedList(token, !saved).catch(() => false)),
    false
  );
  const Icon = saved ? BookmarkMinus : Bookmark;

  return (
    <form action={action}>
      <Button
        disabled={pending}
        type="submit"
        variant={saved ? "ghost" : "default"}
      >
        <Icon aria-hidden />
        {t(saved ? "remove" : "save")}
      </Button>
      {!!error && (
        <p className="text-destructive font-bold" role="alert">
          {t("changeError")}
        </p>
      )}
    </form>
  );
}
