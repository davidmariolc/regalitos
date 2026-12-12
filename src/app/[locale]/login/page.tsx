import { getTranslations } from "next-intl/server";
import { signIn } from "@/features/account/actions";
import { AccountPanel } from "@/features/account/ui/account-panel";
import { Link } from "@/i18n/navigation";
import { Button } from "@/shared/ui/button";

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const t = await getTranslations("Account");
  const { status } = await searchParams;
  const message =
    status === "cancelled" || status === "deleteFailed" ? status : "failed";
  return (
    <AccountPanel title={t("login")}>
      <p className="text-muted-foreground font-semibold">{t("intro")}</p>
      {status === "deleted" && (
        <p className="font-bold" role="status">
          {t("deleted")}
        </p>
      )}
      {status && status !== "deleted" && (
        <p className="text-destructive font-bold" role="alert">
          {t(message)}
        </p>
      )}
      <form action={signIn}>
        <Button className="w-full" type="submit">
          {t("google")}
        </Button>
      </form>
      <Link
        className="text-primary-hover font-extrabold hover:underline"
        href="/"
      >
        {t("back")}
      </Link>
    </AccountPanel>
  );
}
