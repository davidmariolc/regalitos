import { expect, test } from "@playwright/test";

test("el creador agrega un regalo a la lista de ejemplo", async ({
  page,
}, testInfo) => {
  const english = testInfo.project.use.locale === "en-US";
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute(
    "lang",
    english ? "en" : "es"
  );
  const add = page.getByRole("button", {
    name: english ? "Add gift" : "Agregar regalo",
  });
  await add.click();
  const dialog = page.getByRole("dialog");
  const name = dialog.getByRole("textbox", {
    name: english ? "Gift name" : "Nombre del regalo",
  });
  await name.fill("Libro de cocina");
  const quantity = dialog.getByRole("spinbutton");
  await quantity.fill("0");
  await quantity.press("Enter");
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(quantity).toBeFocused();
  await quantity.fill("2");
  await quantity.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(add).toBeFocused();
  const gift = page
    .getByRole("listitem")
    .filter({ hasText: "Libro de cocina" });
  await expect(gift).toContainText(english ? "2 units" : "2 unidades");
});

test("recuerda el idioma elegido al volver al inicio", async ({ page }) => {
  await page.goto("/es");
  await page.getByRole("link", { name: "English" }).click();
  await expect(
    page.getByRole("heading", { name: "My birthday" })
  ).toBeVisible();
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});
