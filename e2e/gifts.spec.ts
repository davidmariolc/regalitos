import { expect, test } from "@playwright/test";

test("el creador agrega un regalo a la lista de ejemplo", async ({
  page,
}, testInfo) => {
  const locale = testInfo.project.use.locale === "en-US" ? "en" : "es";
  const translations = {
    en: {
      language: "English",
      add: "Add gift",
      name: "Gift name",
      units: "2 units",
    },
    es: {
      language: "Español",
      add: "Agregar regalo",
      name: "Nombre del regalo",
      units: "2 unidades",
    },
  };
  const labels = translations[locale];
  const target = translations[locale === "en" ? "es" : "en"];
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
  await page.getByRole("link", { name: target.language }).click();
  await expect(gift).toContainText(target.units);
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

test("un cambio de idioma durante el guardado conserva el regalo enviado", async ({
  page,
}) => {
  await page.goto("/es");
  await page.getByRole("button", { name: "Agregar regalo" }).click();
  await page.getByRole("textbox").fill("Viaje a Cusco");
  await page.getByRole("button", { name: "Agregar a la lista" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("heading", { name: "Viaje a Cusco" })
  ).toBeVisible();
});

test("la portada explica Regalitos y permite practicar una reserva con teclado", async ({
  page,
}, testInfo) => {
  const english = testInfo.project.use.locale === "en-US";
  const requests: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() !== "GET" ||
      !request.url().startsWith("http://127.0.0.1:3100/")
    ) {
      requests.push(request.url());
    }
  });
  await page.goto("/");
  await expect(
    page.getByRole("link", {
      name: english ? "Create my list" : "Crear mi lista",
    })
  ).toHaveAttribute("href", english ? "/en/lists" : "/es/lists");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", {
    name: english ? "Skip to content" : "Saltar al contenido",
  });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();

  const demo = page.getByRole("link", {
    name: english ? "Try the demo" : "Probar la demo",
  });
  await demo.click();
  const reserve = page.getByRole("button", {
    name: english
      ? "Reserve: Wireless headphones"
      : "Reservar: Audífonos inalámbricos",
  });
  await reserve.focus();
  await page.keyboard.press("Space");
  const undo = page.getByRole("button", {
    name: english
      ? "Undo reservation: Wireless headphones"
      : "Deshacer reserva: Audífonos inalámbricos",
  });
  await expect(undo).toBeFocused();
  await expect(page.getByRole("status")).toContainText(
    english ? "Demo reservation confirmed" : "Reserva de ejemplo confirmada"
  );
  await page.keyboard.press("Enter");
  await expect(reserve).toBeFocused();
  await expect(page.getByRole("status")).toContainText(
    english ? "Demo reservation undone" : "Reserva de ejemplo deshecha"
  );

  await expect(
    page
      .getByRole("list", { name: english ? "How it works" : "Cómo funciona" })
      .getByRole("listitem")
  ).toHaveCount(3);
  const faq = page.getByText(
    english
      ? "Do guests need an account?"
      : "¿Mis invitados necesitan una cuenta?",
    { exact: true }
  );
  await faq.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByText(
      english
        ? "Anyone with your private link"
        : "Cualquiera con tu enlace privado",
      { exact: false }
    )
  ).toBeVisible();
  expect(requests).toEqual([]);
});
