import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import es from "../../src/i18n/es.json" with { type: "json" };
import { reservationMail, signInCreator } from "./fixtures";
import settings from "./settings.json" with { type: "json" };

const languages = { es, en };
const modes = ["self", "other"] as const;
const codePattern = /^#[a-f0-9-]{36}$/u;
const sharePattern = /\/share\/[a-f0-9-]{36}$/u;

function text(page: Page, label: string) {
  return page.getByText(label, { exact: true });
}

function button(page: Page, label: string) {
  return page.getByRole("button", { name: label, exact: true });
}

for (const [locale, labels] of Object.entries(languages)) {
  for (const mode of modes) {
    test(`${locale} · ${mode} · publicar, confirmar, comprar parte, revocar y cancelar`, async ({
      page,
      browser,
      isMobile,
    }, testInfo) => {
      const {
        Gifts,
        Lists,
        Sharing,
        SharedList,
        Reservations,
        ReservationEmails,
      } = labels;
      const listName = locale === "es" ? "Cumpleaños de Ana" : "Ana’s birthday";
      const book = locale === "es" ? "Libro de aventuras" : "Adventure book";
      const guestName = "Luis Regalitos";
      const email = `luis-${randomUUID()}@example.test`;

      await signInCreator(
        `${testInfo.project.name}-${locale}-${mode}`,
        page.context()
      );
      await page.goto(`/${locale}/lists`);
      await button(page, Lists.create).click();
      await page.getByLabel(Lists.name).fill(listName);
      await page.getByRole("radio", { name: Lists[mode], exact: true }).check();
      await button(page, Lists.gifts).click();
      await button(page, Gifts.add).click();
      await page.getByLabel(Gifts.name).fill(book);
      await page.getByLabel(Gifts.quantity).fill("3");
      await button(page, Gifts.save).click();
      await expect(text(page, book)).toBeVisible();
      await button(page, Lists.preview).click();
      await button(page, Lists.activate).click();
      await button(page, Sharing.enable).click();

      const link = page.getByLabel(Sharing.link, { exact: true });
      await expect(link).toHaveValue(sharePattern);
      const shared = await link.inputValue();
      const guestContext = await browser.newContext({
        viewport: page.viewportSize(),
        isMobile,
        hasTouch: isMobile,
      });
      try {
        const guest = await guestContext.newPage();
        const observer = await guestContext.newPage();
        await Promise.all([guest.goto(shared), observer.goto(shared)]);
        await expect(guest.locator("html")).toHaveAttribute("lang", locale);
        await expect(
          guest.getByRole("heading", { name: listName })
        ).toBeVisible();

        const reserve = SharedList.reserveGift.replace("{name}", book);
        const count = (label: string) =>
          text(observer, label).locator("..").locator("dd");
        await expect(count(SharedList.available)).toHaveText("3");
        await button(guest, reserve).click();
        await guest.getByLabel(Reservations.guestName).fill(guestName);
        await guest.getByLabel(Reservations.email).fill(email);
        await guest.getByLabel(Reservations.quantity).fill("3");
        await button(guest, Reservations.submit).click();
        await expect(text(guest, Reservations.checkInbox)).toBeVisible();
        await expect(count(SharedList.reserved)).toHaveText("3");
        await expect(button(observer, reserve)).toBeDisabled();

        const confirmation = await reservationMail(
          email,
          ReservationEmails.confirmation_requested.subject
        );
        expect(confirmation.pathname).toBe(`/${locale}/reservation/confirm`);
        expect(confirmation.hash).toMatch(codePattern);
        await guest.goto(confirmation.href);
        await button(guest, Reservations.confirm).click();
        await expect(text(guest, Reservations.confirmed)).toBeVisible();
        await expect(count(SharedList.reserved)).toHaveText("3");

        await page.reload();
        if (mode === "self") {
          await expect(text(page, Reservations.creatorHeading)).toHaveCount(0);
          const creatorView = await page.context().newPage();
          await creatorView.goto(shared);
          await expect(text(creatorView, book)).toBeVisible();
          await expect(text(creatorView, SharedList.reserved)).toHaveCount(0);
          await expect(text(creatorView, SharedList.purchased)).toHaveCount(0);
          await creatorView.close();
        } else {
          await expect(text(page, Reservations.creatorHeading)).toBeVisible();
          await expect(text(page, guestName)).toBeVisible();
        }
        await expect(text(page, email)).toHaveCount(0);
        await expect(text(observer, guestName)).toHaveCount(0);

        const personal = await reservationMail(
          email,
          ReservationEmails.confirmed.subject
        );
        expect(personal.pathname).toBe(`/${locale}/reservation/manage`);
        expect(personal.hash).not.toBe(confirmation.hash);
        await text(observer, Reservations.recoveryHeading).click();
        await observer.getByLabel(Reservations.recoveryEmail).fill(email);
        await button(observer, Reservations.recoverySubmit).click();
        await expect(text(observer, Reservations.recoveryResult)).toBeVisible();
        const endpoint = new URL("/api/reservation-mail", shared).href;
        expect((await observer.request.post(endpoint)).status()).toBe(401);
        expect(
          (
            await observer.request.post(endpoint, {
              headers: { Authorization: `Bearer ${settings.mailSecret}` },
            })
          ).status()
        ).toBe(204);
        const recovered = await reservationMail(
          email,
          ReservationEmails.personal_link_recovered.subject
        );
        expect(recovered.href).toBe(personal.href);
        await guest.goto(recovered.href);
        await guest.getByLabel(Reservations.purchasedQuantity).fill("2");
        await button(guest, Reservations.buy).click();
        await expect(count(SharedList.purchased)).toHaveText("2");
        await expect(count(SharedList.available)).toHaveText("1");
        await button(guest, Reservations.undo).click();
        await expect(count(SharedList.reserved)).toHaveText("2");

        await button(page, Sharing.disable).click();
        await expect(link).toHaveCount(0);
        expect((await observer.request.get(shared)).status()).toBe(404);
        expect((await observer.reload())?.status()).toBe(404);
        await guest.reload();
        await button(guest, Reservations.cancel).click();
        await expect(text(guest, Reservations.cancelled)).toBeVisible();
      } finally {
        await guestContext.close();
      }
    });
  }
}

test("el endpoint de Cron entrega el recordatorio de siete días al buzón", async ({
  request,
  page,
}) => {
  const response = await request.post("/api/reservation-mail", {
    headers: { Authorization: `Bearer ${settings.mailSecret}` },
  });
  expect(response.status()).toBe(204);
  const reminder = await reservationMail(
    "reminder@example.test",
    es.ReservationEmails.reminder.subject
  );
  expect(reminder.pathname).toBe("/es/reservation/manage");
  await page.goto(reminder.href);
  await expect(text(page, "Cuaderno")).toBeVisible();
  await expect(text(page, "1 unidad reservada")).toBeVisible();
});
