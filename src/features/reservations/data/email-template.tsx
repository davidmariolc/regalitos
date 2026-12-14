import "server-only";
import { render } from "@react-email/render";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { getPathname } from "@/i18n/navigation";
import { reservationCode } from "../domain";

const linkedMessage = z.object({
  kind: z.enum([
    "confirmation_requested",
    "confirmed",
    "personal_link_recovered",
    "reminder",
  ]),
  token: reservationCode,
});
const notice = z.object({
  kind: z.enum(["quantity_reduced", "gift_deleted", "list_deleted"]),
  token: z.null(),
});
export const reservationEmail = z.intersection(
  z.object({
    id: z.uuid(),
    lease: z.uuid(),
    locale: z.enum(["es", "en"]),
    email: z.email(),
    gift: z.string(),
  }),
  z.union([linkedMessage, notice])
);

export async function renderReservationEmail(
  message: z.infer<typeof reservationEmail>,
  site: URL
) {
  const { gift, kind, locale, token } = message;
  const t = await getTranslations({ locale, namespace: "ReservationEmails" });
  const subject = t(`${kind}.subject`);
  const purpose = kind === "confirmation_requested" ? "confirm" : "manage";
  const link =
    token &&
    new URL(
      `${getPathname({ href: `/reservation/${purpose}`, locale })}#${token}`,
      site
    ).href;
  const template = (
    <html lang={locale}>
      <body>
        <h1>{subject}</h1>
        <p>{t(`${kind}.body`, { gift })}</p>
        {!!link && <a href={link}>{t(purpose)}</a>}
        <p>Regalitos</p>
      </body>
    </html>
  );
  const [html, text] = await Promise.all([
    render(template),
    render(template, { plainText: true }),
  ]);
  return { subject, html, text };
}
