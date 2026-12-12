import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { deleteAccount, signOut } from "@/features/account/actions";
import { currentCreator } from "@/features/account/data/supabase";
import { AccountPanel } from "@/features/account/ui/account-panel";
import { Link } from "@/i18n/navigation";
import { Button } from "@/shared/ui/button";

export default async function Account({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; confirm?: string }>;
}) {
  const creator = await currentCreator();
  if (!creator) {
    redirect(`/${await getLocale()}/login`);
  }
  const t = await getTranslations("Account");
  const { status, confirm } = await searchParams;
  if (confirm === "delete") {
    const confirmDeletion = deleteAccount.bind(null, creator.id);
    return (
      <AccountPanel title={t("confirmTitle")}>
        <p className="wrap-anywhere">
          {t("warning", { email: creator.email })}
        </p>
        <form action={confirmDeletion}>
          <Button
            className="bg-destructive w-full"
            name="confirm"
            type="submit"
            value="delete"
          >
            {t("confirm")}
          </Button>
        </form>
        <Link className="font-extrabold hover:underline" href="/account">
          {t("cancel")}
        </Link>
      </AccountPanel>
    );
  }
  return (
    <AccountPanel title={t("settings")}>
      <p className="text-muted-foreground font-bold wrap-anywhere">
        {creator.email}
      </p>
      {(status === "logoutFailed" || status === "deleteFailed") && (
        <p role="alert">{t(status)}</p>
      )}
      <Link
        className="text-primary-hover font-extrabold hover:underline"
        href="/lists"
        prefetch={false}
      >
        {t("lists")}
      </Link>
      <form action={signOut}>
        <Button className="w-full" type="submit">
          {t("logout")}
        </Button>
      </form>
      <Link
        className="text-destructive border-border border-t pt-5 font-bold hover:underline"
        href="/account?confirm=delete"
        prefetch={false}
      >
        {t("delete")}
      </Link>
    </AccountPanel>
  );
}
