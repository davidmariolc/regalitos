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
    share: "Compartir resumen",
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
    share: "Share summary",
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
    await button(share).click();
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
});
