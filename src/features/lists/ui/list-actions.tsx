import { useTranslations } from "next-intl";
import { AlertDialog } from "radix-ui";
import { useActionState, useCallback, useState } from "react";
import { Button } from "@/shared/ui/button";
import { manageList } from "../actions";
import type { GiftList, ListDetails } from "../domain/list";

function ShareSummary({ details }: { details: ListDetails }) {
  const t = useTranslations("Lists");
  const [result, setResult] = useState("");
  const summary = [
    details.name,
    details.event_date,
    details.welcome,
    details.description,
  ]
    .filter(Boolean)
    .join("\n");
  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(summary);
      setResult("copied");
    } catch {
      setResult("manual");
    }
  }, [summary]);
  return (
    <div className="grid gap-3">
      <label className="grid gap-2 font-bold">
        {t("summary")}
        <textarea
          className="border-input rounded-xl border p-3 font-normal"
          readOnly
          rows={3}
          value={summary}
        />
      </label>
      <Button onClick={copy}>{t("copy")}</Button>
      {result !== "" && <p role="status">{t(result)}</p>}
    </div>
  );
}

function DeleteList({
  action,
  error,
  pending,
}: {
  error: string;
  action: (form: FormData) => void;
  pending: boolean;
}) {
  const t = useTranslations("Lists");
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>
        <Button className="text-destructive" variant="ghost">
          {t("delete")}
        </Button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="bg-foreground/40 fixed inset-0" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 w-[min(100%-2rem,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-white p-6 shadow-xl">
          <AlertDialog.Title className="text-2xl font-black">
            {t("confirmTitle")}
          </AlertDialog.Title>
          <AlertDialog.Description className="my-4">
            {t("warning")}
          </AlertDialog.Description>
          <form action={action} className="flex flex-wrap gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="ghost">{t("cancel")}</Button>
            </AlertDialog.Cancel>
            {error !== "" && !pending && <p role="alert">{t(error)}</p>}
            <Button
              className="bg-destructive"
              disabled={pending}
              name="confirm"
              type="submit"
              value="delete"
            >
              {t("confirm")}
            </Button>
          </form>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export function ListActions({
  list,
  details,
  saving,
}: {
  list: GiftList;
  details: ListDetails;
  saving: boolean;
}) {
  const t = useTranslations("Lists");
  const [error, action, pending] = useActionState(
    manageList.bind(null, list.id),
    ""
  );
  const preview = details.step === "preview";
  return (
    <fieldset
      className="border-border mt-6 grid gap-4 border-t pt-5"
      disabled={saving || pending}
    >
      {preview && list.status === "draft" && (
        <>
          {!details.name.trim() && <p>{t("required")}</p>}
          <form action={action}>
            <Button
              className="w-full"
              disabled={!details.name.trim()}
              name="action"
              type="submit"
              value="activate"
            >
              {t("activate")}
            </Button>
          </form>
        </>
      )}
      {preview &&
        list.status === "active" &&
        (list.mode_locked ? (
          <ShareSummary details={details} />
        ) : (
          <form action={action} className="grid gap-3">
            <p>{t("shareHint", { mode: t(details.mode) })}</p>
            <Button name="action" type="submit" value="share">
              {t("share")}
            </Button>
          </form>
        ))}
      {error !== "" && (
        <p className="text-destructive font-bold" role="alert">
          {t(error)}
        </p>
      )}
      <div className="flex flex-wrap justify-between gap-2">
        <form action={action} className="flex flex-wrap gap-2">
          {list.status === "active" && (
            <Button name="action" type="submit" value="close" variant="ghost">
              {t("close")}
            </Button>
          )}
          {list.status === "closed" && (
            <Button name="action" type="submit" value="reopen" variant="ghost">
              {t("reopen")}
            </Button>
          )}
          {list.status === "archived" ? (
            <Button name="action" type="submit" value="restore">
              {t("restore")}
            </Button>
          ) : (
            <Button name="action" type="submit" value="archive" variant="ghost">
              {t("archive")}
            </Button>
          )}
        </form>
        <DeleteList action={action} error={error} pending={pending} />
      </div>
    </fieldset>
  );
}
