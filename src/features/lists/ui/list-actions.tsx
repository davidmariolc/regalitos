import { useTranslations } from "next-intl";
import { AlertDialog } from "radix-ui";
import { useActionState } from "react";
import { Button } from "@/shared/ui/button";
import { manageList } from "../actions";
import type { GiftList, ListDetails } from "../domain/list";
import { transitions } from "../domain/list";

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
  hasUnsavedChanges,
}: {
  list: GiftList;
  details: ListDetails;
  hasUnsavedChanges: boolean;
}) {
  const t = useTranslations("Lists");
  const allowed = transitions(list);
  const [error, action, pending] = useActionState(
    async (_previous: string, form: FormData) => {
      const sharing = form.get("action") === "share";
      if (sharing) {
        const summary = [
          details.name,
          details.event_date,
          details.welcome,
          details.description,
        ]
          .filter(Boolean)
          .join("\n");
        try {
          await navigator.clipboard.writeText(summary);
        } catch {
          return "copyFailed";
        }
      }
      const result = await manageList(list.id, form);
      return sharing && !result ? "copied" : result;
    },
    ""
  );
  const preview = details.step === "preview";
  return (
    <fieldset
      className="border-border mt-6 grid gap-4 border-t pt-5"
      disabled={hasUnsavedChanges || pending}
    >
      {preview && !!allowed.activate && (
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
      {preview && !!allowed.share && (
        <form action={action} className="grid gap-3">
          {!list.mode_locked && (
            <p>{t("shareHint", { mode: t(details.mode) })}</p>
          )}
          <input name="mode" type="hidden" value={details.mode} />
          <Button name="action" type="submit" value="share">
            {t("share")}
          </Button>
          {error === "copied" && <p role="status">{t("copied")}</p>}
        </form>
      )}
      {error !== "" && error !== "copied" && (
        <p className="text-destructive font-bold" role="alert">
          {t(error)}
        </p>
      )}
      <div className="flex flex-wrap justify-between gap-2">
        <form action={action} className="flex flex-wrap gap-2">
          {(["close", "reopen", "restore", "archive"] as const).map((key) =>
            allowed[key] ? (
              <Button
                key={key}
                name="action"
                type="submit"
                value={key}
                variant={key === "restore" ? "default" : "ghost"}
              >
                {t(key)}
              </Button>
            ) : null
          )}
        </form>
        <DeleteList
          action={action}
          error={error === "copied" ? "" : error}
          pending={pending}
        />
      </div>
    </fieldset>
  );
}
