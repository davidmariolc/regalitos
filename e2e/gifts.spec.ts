import { expect, test } from "@playwright/test";

test("el creador agrega un regalo a la lista de ejemplo", async ({
  page,
}, testInfo) => {
  const locale = testInfo.project.use.locale === "en-US" ? "en" : "es";
  const labels = {
    en: { add: "Add gift", name: "Gift name", units: "2 units" },
    es: {
      add: "Agregar regalo",
      name: "Nombre del regalo",
      units: "2 unidades",
    },
  }[locale];
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  const add = page.getByRole("button", {
    name: labels.add,
  });
  await add.click();
  const dialog = page.getByRole("dialog");
  const name = dialog.getByRole("textbox", {
    name: labels.name,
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
  await expect(gift).toContainText(labels.units);
  await page
    .getByRole("link", { name: locale === "en" ? "Español" : "English" })
    .click();
  await expect(gift).toContainText(locale === "en" ? "2 unidades" : "2 units");
});

test("recuerda el idioma elegido al volver al inicio", async ({
  page,
  context,
}) => {
  await page.goto("/es");
  await page.getByRole("link", { name: "English" }).click();
  await expect(
    page.getByRole("heading", { name: "My birthday" })
  ).toBeVisible();
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto("/");
  await expect(reopened.locator("html")).toHaveAttribute("lang", "en");
});

test("un envío anterior no cierra el formulario recién abierto", async ({
  page,
}) => {
  await page.goto("/es");
  const add = page.getByRole("button", { name: "Agregar regalo" });
  await add.click();
  const name = page.getByRole("textbox");
  await name.fill("Libro");
  await page.getByRole("button", { name: "Agregar a la lista" }).click();
  await page.keyboard.press("Escape");
  await add.click();
  await name.fill("Viaje");
  await expect(page.getByText("Libro", { exact: true })).toBeAttached();
  await expect(name).toHaveValue("Viaje");
});
