"use client";

import { Copy, Download, Share2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ChangeEvent, FocusEvent } from "react";
import { useActionState, useCallback, useEffect, useState } from "react";
import { getPathname } from "@/i18n/navigation";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { sharedPath } from "../domain/share";
import { updateListShare } from "../share-actions";

function ShareOptions({
  disabled,
  name,
  url,
}: {
  disabled: boolean;
  name: string;
  url: string;
}) {
  const t = useTranslations("Sharing");
  const [text, setText] = useState(() => t("invitation", { name }));
  const [feedback, setFeedback] = useState("");
  const [native, setNative] = useState(false);

  useEffect(() => {
    setNative(typeof navigator.share === "function");
  }, []);

  const selectLink = useCallback((event: FocusEvent<HTMLInputElement>) => {
    event.currentTarget.select();
  }, []);
  const editMessage = useCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    setText(event.currentTarget.value);
  }, []);

  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback("copied");
    } catch {
      setFeedback("copyFailed");
    }
  }, [url]);

  const download = useCallback(async () => {
    try {
      const { toDataURL } = await import("qrcode");
      const qr = await toDataURL(url, { width: 480 });
      const anchor = document.createElement("a");
      anchor.href = qr;
      anchor.download = "regalitos-qr.png";
      anchor.click();
      setFeedback("");
    } catch {
      setFeedback("qrFailed");
    }
  }, [url]);

  const share = useCallback(async () => {
    try {
      await navigator.share({ title: name, text, url });
      setFeedback("");
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) {
        setFeedback("shareFailed");
      }
    }
  }, [name, text, url]);

  const whatsapp = new URL("https://wa.me/");
  whatsapp.searchParams.set(
    "text",
    [text.trim(), url].filter(Boolean).join("\n")
  );

  return (
    <div className="grid gap-3">
      <label className="grid gap-1 font-bold">
        {t("link")}
        <Input onFocus={selectLink} readOnly value={url} />
      </label>
      <label className="grid gap-1 font-bold">
        {t("message")}
        <textarea
          className="border-border min-h-24 w-full rounded-2xl border p-3 font-normal"
          onChange={editMessage}
          value={text}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button onClick={copy}>
          <Copy aria-hidden className="size-4" />
          {t("copy")}
        </Button>
        <a
          aria-disabled={disabled}
          className={buttonVariants({
            variant: "ghost",
            className: "aria-disabled:opacity-60",
          })}
          href={disabled ? undefined : whatsapp.href}
          rel="noreferrer"
          target="_blank"
        >
          {t("whatsapp")}
        </a>
        <Button onClick={download} variant="ghost">
          <Download aria-hidden className="size-4" />
          {t("qr")}
        </Button>
        {!!native && (
          <Button onClick={share} variant="ghost">
            <Share2 aria-hidden className="size-4" />
            {t("native")}
          </Button>
        )}
      </div>
      <p className="text-sm font-bold" role="status">
        {!!feedback && t(feedback)}
      </p>
    </div>
  );
}

export function SharePanel({
  disabled,
  id,
  locked,
  mode,
  name,
  site,
  token,
}: {
  disabled: boolean;
  id: string;
  locked: boolean;
  mode: "self" | "other";
  name: string;
  site: string | undefined;
  token: string | null;
}) {
  const locale = useLocale();
  const t = useTranslations("Sharing");
  const lists = useTranslations("Lists");
  const [origin, setOrigin] = useState(site);
  const [error, action, pending] = useActionState(
    (_previous: string, form: FormData) =>
      updateListShare({ id, mode, token }, form),
    ""
  );

  useEffect(() => {
    if (!site) {
      setOrigin(window.location.origin);
    }
  }, [site]);

  const path = token ? getPathname({ href: sharedPath(token), locale }) : null;
  const url = path && origin ? new URL(path, origin).href : null;

  return (
    <fieldset
      className="border-border mt-6 grid gap-3 rounded-3xl border p-4 sm:p-5"
      disabled={disabled || pending}
    >
      <legend className="px-2 text-lg font-black">{t("title")}</legend>
      {!!url && (
        <ShareOptions
          disabled={disabled || pending}
          key={url}
          name={name}
          url={url}
        />
      )}
      <p className="text-muted-foreground text-sm">
        {token ? t("revokeHint") : null}
        {token || locked ? null : t("lockHint", { mode: lists(mode) })}
      </p>
      <form action={action} className="flex flex-wrap gap-2">
        {token ? (
          <>
            <Button
              name="operation"
              type="submit"
              value="replace"
              variant="ghost"
            >
              {t("replace")}
            </Button>
            <Button
              name="operation"
              type="submit"
              value="disable"
              variant="ghost"
            >
              {t("disable")}
            </Button>
          </>
        ) : (
          <Button name="operation" type="submit" value="enable">
            {t("enable")}
          </Button>
        )}
      </form>
      {!!error && (
        <p className="text-destructive font-bold" role="alert">
          {t(error)}
        </p>
      )}
    </fieldset>
  );
}
