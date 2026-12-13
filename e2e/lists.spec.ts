import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

async function login(page: Page, locale: "es" | "en") {
  await page.goto(`/${locale}/lists`);
  await page.getByRole("button", { name: "Google" }).click();
  await page
    .getByRole("link", { name: locale === "es" ? "Mis listas" : "My lists" })
    .click();
}

test("el creador retoma su borrador y sus pasos incluso al cambiar de idioma", async ({
  page,
}) => {
  await login(page, "es");
  await page.getByRole("button", { name: "Crear lista" }).click();
  await page.getByLabel("Nombre de la lista").fill("La boda de Ana");
  await page.getByLabel("Para otra persona").check();
  await page.getByLabel("Ocasión").selectOption("wedding");
  await page.getByLabel("Fecha").fill("2000-01-01");
  await page.getByLabel("Descripción").fill("En Lima");
  await page.getByLabel("Portada").selectOption("present");
  await page.getByLabel("Mensaje de bienvenida").fill("¡Gracias!");
  await page.getByRole("button", { name: "Regalos", exact: true }).click();
  await expect(page.getByText("Guardado", { exact: true })).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Regalos", exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Vista previa" }).click();
  await expect(page.getByText("¡Gracias!")).toBeVisible();
  await page.getByRole("link", { name: "English" }).click();
  await expect(page.getByText("¡Gracias!")).toBeVisible();
  await page.getByRole("link", { name: "My lists" }).click();
  await expect(page.getByRole("heading", { name: "Drafts" })).toBeVisible();
  await page.getByRole("link", { name: "La boda de Ana" }).click();
  await page.getByRole("button", { name: "Customize" }).click();
  await expect(page.getByLabel("For someone else")).toBeChecked();
  await expect(page.getByLabel("Occasion")).toHaveValue("wedding");
  await expect(page.getByLabel("Date")).toHaveValue("2000-01-01");
  await expect(page.getByLabel("Description")).toHaveValue("En Lima");
  await expect(page.getByLabel("Cover")).toHaveValue("present");
  await page.getByLabel("List name").fill("Ana y Luis");
  await page.reload();
  await expect(page.getByLabel("List name")).toHaveValue("Ana y Luis");
});

const actions = {
  es: {
    create: "Crear lista",
    name: "Nombre de la lista",
    preview: "Vista previa",
    activate: "Activar lista",
    share: "Copiar resumen para compartir",
    customize: "Personalizar",
    other: "Para otra persona",
    close: "Cerrar lista",
    reopen: "Reabrir lista",
    archive: "Archivar lista",
    restore: "Restaurar lista",
    remove: "Eliminar lista",
    cancel: "Cancelar",
    confirm: "Eliminar definitivamente",
    title: "Mis listas",
  },
  en: {
    create: "Create list",
    name: "List name",
    preview: "Preview",
    activate: "Activate list",
    share: "Copy summary to share",
    customize: "Customize",
    other: "For someone else",
    close: "Close list",
    reopen: "Reopen list",
    archive: "Archive list",
    restore: "Restore list",
    remove: "Delete list",
    cancel: "Cancel",
    confirm: "Delete permanently",
    title: "My lists",
  },
} as const;

for (const locale of ["es", "en"] as const) {
  test(`el creador organiza la lista, fija la modalidad al compartir y confirma el borrado en ${locale}`, async ({
    page,
  }) => {
    const {
      create,
      name,
      preview,
      activate,
      share,
      customize,
      other,
      close,
      reopen,
      archive,
      restore,
      remove,
      cancel,
      confirm,
      title,
    } = actions[locale];
    const button = (label: string) =>
      page.getByRole("button", { name: label, exact: true });
    await login(page, locale);
    await button(create).click();
    await page.getByLabel(name).fill("Ana");
    await button(preview).click();
    await button(activate).click();
    await button(customize).click();
    await page.getByLabel(other).check();
    await button(preview).click();
    await page.context().grantPermissions(["clipboard-write"]);
    await button(share).click();
    await expect(
      page.getByText(locale === "es" ? "Texto copiado." : "Text copied.")
    ).toBeVisible();
    await button(customize).click();
    await expect(page.getByLabel(other)).toBeDisabled();
    await button(close).click();
    await button(reopen).click();
    await button(archive).click();
    await expect(button(restore)).toBeVisible();
    await page.reload();
    await button(restore).click();
    await expect(button(close)).toBeVisible();
    await expect(page.getByLabel(other)).toBeDisabled();
    await expect(page.getByLabel(other)).toBeChecked();
    await button(remove).click();
    await button(cancel).click();
    await button(remove).click();
    await button(confirm).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ana" })).toHaveCount(0);
  });
}

for (const locale of ["es", "en"] as const) {
  test(`un segundo creador no puede abrir una lista ajena en ${locale}`, async ({
    page,
    browser,
  }) => {
    const { create, name, title } = actions[locale];
    await login(page, locale);
    await page.getByRole("button", { name: create }).click();
    await page.getByLabel(name).fill("Cumpleaños de Ana");
    await page.getByRole("link", { name: title }).click();
    const link = page.getByRole("link", { name: "Cumpleaños de Ana" });
    await expect(link).toBeVisible();
    const href = await link.getAttribute("href");
    const other = await browser.newPage({
      baseURL: new URL(page.url()).origin,
    });
    try {
      await login(other, locale);
      await expect(other.getByRole("heading", { name: title })).toBeVisible();
      await expect(
        other.getByRole("link", { name: "Cumpleaños de Ana" })
      ).toHaveCount(0);
      await other.goto(String(href));
      await expect(other.getByRole("heading", { name: "404" })).toBeVisible();
      await expect(other.getByLabel(name)).toHaveCount(0);
    } finally {
      await other.close();
    }
  });
}

test("el límite de 20 listas activas conserva el borrador en ambos idiomas", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await login(page, "es");
  const button = (label: string) =>
    page.getByRole("button", { name: label, exact: true });
  const { create, name, preview, activate, close, title } = actions.es;
  async function activateList(i: number) {
    await button(create).click();
    await page.getByLabel(name).fill(`Fiesta ${i}`);
    await button(preview).click();
    await button(activate).click();
    if (i <= 20) {
      await expect(button(close)).toBeVisible();
      await page.getByRole("link", { name: title }).click();
    }
  }
  for (let i = 1; i <= 21; i += 1) {
    // biome-ignore lint/performance/noAwaitInLoops: Las listas se crean desde la misma pestaña en orden.
    await activateList(i);
  }
  const warning = page.getByRole("main").getByRole("alert");
  await expect(warning).toContainText("20 listas activas");
  await page.getByRole("link", { name: "English" }).click();
  await button(actions.en.activate).click();
  await expect(warning).toContainText("20 active lists");
  await page.getByRole("link", { name: actions.en.title }).click();
  await expect(
    page.getByRole("heading", { name: "Active lists · 20" })
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Drafts · 1" })).toBeVisible();

  const link = (label: string) => page.getByRole("link", { name: label });
  await link("Fiesta 20").click();
  await button(actions.en.close).click();
  await expect(button(actions.en.reopen)).toBeVisible();
  await link(actions.en.title).click();
  await link("Fiesta 21").click();
  await button(actions.en.activate).click();
  await expect(button(actions.en.close)).toBeVisible();
  await link(actions.en.title).click();
  await link("Fiesta 20").click();
  await button(actions.en.reopen).click();
  await expect(warning).toContainText("20 active lists");
  await link("Español").click();
  await button(actions.es.reopen).click();
  await expect(warning).toContainText("20 listas activas");

  await link(title).click();
  await link("Fiesta 21").click();
  await button(actions.es.archive).click();
  await expect(button(actions.es.restore)).toBeVisible();
  await link(title).click();
  await link("Fiesta 20").click();
  await button(actions.es.reopen).click();
  await expect(button(close)).toBeVisible();
  await link(title).click();
  await link("Fiesta 21").click();
  await button(actions.es.restore).click();
  await expect(warning).toContainText("20 listas activas");
  await link("English").click();
  await button(actions.en.restore).click();
  await expect(warning).toContainText("20 active lists");
});

test("otra pestaña no sobrescribe campos al avanzar ni fija una modalidad distinta", async ({
  page,
}) => {
  await login(page, "es");
  await page.getByRole("button", { name: "Crear lista" }).click();
  const name = page.getByLabel("Nombre de la lista");
  const preview = page.getByRole("button", { name: "Vista previa" });
  await name.fill("Primera");
  await preview.click();
  await page.getByRole("button", { name: "Activar lista" }).click();
  await expect(
    page.getByRole("button", { name: "Cerrar lista" })
  ).toBeVisible();
  const other = await page.context().newPage();
  await other.goto(page.url());
  await other.getByRole("button", { name: "Personalizar" }).click();
  await other.getByLabel("Nombre de la lista").fill("Segunda");
  await other.getByLabel("Para otra persona").check();
  await expect(other.getByText("Guardado", { exact: true })).toBeVisible();
  await page.bringToFront();
  await page.context().grantPermissions(["clipboard-write"]);
  await page
    .getByRole("button", { name: "Copiar resumen para compartir" })
    .click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "La modalidad cambió"
  );
  await page.getByRole("button", { name: "Regalos" }).click();
  await expect(page.getByText("Guardado", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Personalizar" }).click();
  await expect(name).toHaveValue("Segunda");
  await expect(page.getByLabel("Para otra persona")).toBeChecked();
  await expect(page.getByLabel("Para mí")).toBeEnabled();
});

test("el creador agrega manualmente, revisa, edita y elimina regalos en ambos idiomas", async ({
  page,
}) => {
  await login(page, "es");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Crear lista").click();
  await button("Regalos").click();
  await button("Agregar regalo").click();
  await expect(page.getByLabel("Cantidad deseada")).toHaveValue("1");
  await page.getByLabel("Enlace de compra").fill("http://127.0.0.1");
  await button("Importar").click();
  await expect(page.getByText("continúa manualmente")).toBeVisible();
  await page.getByLabel("Enlace de compra").clear();
  await page.getByLabel("Nombre del regalo").fill("Viaje");
  await page.getByLabel("Cantidad deseada").fill("1.5");
  await button("Guardar regalo").click();
  await expect(page.getByLabel("Cantidad deseada")).toBeVisible();
  await page.getByLabel("Cantidad deseada").fill("2");
  await page.getByLabel("Precio estimado").fill("45.90");
  await page.getByLabel("Moneda").selectOption("USD");
  await page.getByLabel("Prioridad").selectOption("love");
  await button("Guardar regalo").click();
  await expect(page.getByText("Viaje")).toBeVisible();
  await page.getByRole("link", { name: "English" }).click();
  await expect(page.getByText("I’d love it!")).toBeVisible();
  await button("Edit gift").click();
  await expect(page.getByLabel("Estimated price")).toHaveValue("45.9");
  await page.getByLabel("Gift name").fill("Cusco");
  await button("Save gift").click();
  await expect(page.getByText("Cusco")).toBeVisible();
  await button("Preview").click();
  await expect(page.getByText("Cusco")).toBeVisible();
  await button("Gifts").click();
  await button("Delete gift").click();
  await expect(page.getByText("Cusco")).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("Cusco")).toHaveCount(0);
});

test("el creador reintenta una imagen válida cuando Storage vuelve a responder", async ({
  page,
}) => {
  await login(page, "es");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Crear lista").click();
  await button("Regalos").click();
  const list = new URL(page.url()).pathname.split("/").at(-1);
  await button("Agregar regalo").click();
  await page.getByLabel("Nombre del regalo").fill("Libro");
  const save = button("Guardar regalo");
  await page.getByLabel("Imagen (JPG").setInputFiles({
    name: "foto.png",
    mimeType: "image/png",
    buffer: await save.screenshot(),
  });
  const setStorageAvailable = (available: boolean) =>
    page.request.post("http://127.0.0.1:3101/storage/test/availability", {
      data: { list, available },
    });
  expect((await setStorageAvailable(false)).ok()).toBe(true);
  await save.click();
  await expect(
    page.getByText("No pudimos guardar la imagen. Vuelve a intentarlo.")
  ).toBeVisible();
  await expect(
    page.getByText("Elige una imagen válida", { exact: false })
  ).toHaveCount(0);
  expect((await setStorageAvailable(true)).ok()).toBe(true);
  await save.click();
  await expect(page.getByRole("heading", { name: "Libro" })).toBeVisible();
  await expect(page.locator("article img")).not.toHaveJSProperty(
    "naturalWidth",
    0
  );
});

test("el creador corrige una imagen inválida y conserva la imagen al recargar", async ({
  page,
}) => {
  await login(page, "es");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Crear lista").click();
  await button("Regalos").click();
  await button("Agregar regalo").click();
  await page.getByLabel("Nombre del regalo").fill("Libro");
  const input = page.getByLabel("Imagen (JPG");
  await input.setInputFiles({
    name: "foto.png",
    mimeType: "image/png",
    buffer: Buffer.from("invalid"),
  });
  await button("Guardar regalo").click();
  await expect(
    page.getByText("Elige una imagen válida", { exact: false })
  ).toBeVisible();
  await input.setInputFiles({
    name: "empty.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(0),
  });
  await button("Guardar regalo").click();
  await expect(
    page.getByText("Elige una imagen válida", { exact: false })
  ).toBeVisible();
  const photo = Buffer.alloc(5 * 1024 * 1024);
  (await button("Guardar regalo").screenshot()).copy(photo);
  await input.setInputFiles({
    name: "foto.png",
    mimeType: "image/png",
    buffer: photo,
  });
  const upload = page.waitForRequest(
    (request) =>
      request.method() === "POST" && !!request.headers()["next-action"]
  );
  await button("Guardar regalo").click();
  const size = Number(await (await upload).headerValue("content-length"));
  expect(size).toBeGreaterThan(0);
  expect(size).toBeLessThan(4_500_000);
  await expect(page.getByText("Libro", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator("article img")).toHaveJSProperty("complete", true);
  await expect(page.locator("article img")).not.toHaveJSProperty(
    "naturalWidth",
    0
  );
  const image = await page.locator("article img").getAttribute("src");
  await button("Eliminar lista").click();
  await button("Eliminar definitivamente").click();
  await expect(page.getByRole("heading", { name: "Mis listas" })).toBeVisible();
  await expect
    .poll(async () => (await page.request.get(String(image))).status())
    .toBe(404);
});
