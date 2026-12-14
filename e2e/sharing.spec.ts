import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import jsQR from "jsqr";
import sharp from "sharp";

const reserveEn = /Reserve:/u;

const reserveEs = /Reservar:/u;

const sharePattern = /\/share\/[a-f0-9-]{36}$/u;

async function editList(page: Page, name: string) {
  await page.goto("/es/lists");
  await page.getByRole("button", { name: "Google" }).click();
  await page.getByRole("link", { name: "Mis listas" }).click();
  await page.getByRole("button", { name: "Crear lista" }).click();
  await page.getByLabel("Nombre de la lista").fill(name);
}

async function enableShare(page: Page) {
  await page.getByRole("button", { name: "Vista previa" }).click();
  await page.getByRole("button", { name: "Activar lista" }).click();
  await page.getByRole("button", { name: "Generar enlace privado" }).click();
  await expect(page.getByLabel("Enlace privado", { exact: true })).toHaveValue(
    sharePattern
  );
}

test("el enlace y el QR permiten consultar sin sesión hasta que el creador revoca el acceso", async ({
  page,
  browser,
  isMobile,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      value: (data: ShareData) => {
        document.documentElement.dataset.nativeShare = JSON.stringify(data);
        return Promise.resolve();
      },
    });
  });
  await editList(page, "Fiesta privada");
  await page.getByLabel("Portada").selectOption("birthday");
  await page.getByLabel("Mensaje de bienvenida").fill("Un saludo secreto");
  await enableShare(page);

  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const link = page.getByLabel("Enlace privado", { exact: true });
  const url = await link.inputValue();
  await button("Copiar enlace").click();
  await expect(page.getByText("Enlace copiado.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
  await page.getByLabel("Mensaje para compartir").fill("¡Ven a mi fiesta!");
  const whatsapp = new URL(
    String(
      await page
        .getByRole("link", { name: "Compartir por WhatsApp" })
        .getAttribute("href")
    )
  );
  expect(whatsapp.host).toBe("wa.me");
  expect(whatsapp.searchParams.get("text")).toBe(`¡Ven a mi fiesta!\n${url}`);
  await button("Más opciones para compartir").click();
  expect(
    JSON.parse(
      String(await page.locator("html").getAttribute("data-native-share"))
    )
  ).toMatchObject({ title: "Fiesta privada", text: "¡Ven a mi fiesta!", url });

  const download = page.waitForEvent("download");
  await button("Descargar QR").click();
  const qr = await download;
  expect(qr.suggestedFilename()).toBe("regalitos-qr.png");
  const pixels = await sharp(await readFile(await qr.path()))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const decoded = jsQR(
    new Uint8ClampedArray(pixels.data),
    pixels.info.width,
    pixels.info.height
  );
  expect(decoded?.data).toBe(url);

  const guest = await browser.newPage({
    viewport: page.viewportSize(),
    isMobile,
    hasTouch: isMobile,
  });
  try {
    const social = await guest.request.get(url, {
      headers: { "User-Agent": "WhatsApp/2.26", "Sec-Fetch-Mode": "navigate" },
    });
    const preview = await social.text();
    expect(preview).toContain(
      'property="og:title" content="Fiesta privada | Regalitos"'
    );
    expect(preview).toContain('property="og:site_name" content="Regalitos"');
    expect(preview).toContain(
      'property="og:image" content="http://127.0.0.1:3100/share-covers/birthday.png"'
    );
    expect(preview).not.toContain('property="og:description"');
    expect(preview).not.toContain("Un saludo secreto");
    const otherPreview = await guest.request.get(url, {
      headers: { "User-Agent": "quora link preview" },
    });
    const previewHtml = await otherPreview.text();
    expect(previewHtml).toContain('property="og:title"');
    expect(previewHtml).not.toContain("Un saludo secreto");
    const unknownPreview = await guest.request.get(url, {
      headers: { "User-Agent": "Example Unfurler/1.0" },
    });
    expect(await unknownPreview.text()).not.toContain("Un saludo secreto");
    expect(
      (
        await guest.request.get(new URL("/share-covers/birthday.png", url).href)
      ).headers()["content-type"]
    ).toBe("image/png");

    const inAppBrowser = await guest.request.get(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 [Pinterest/Android]",
        "Sec-Fetch-Mode": "navigate",
      },
    });
    expect(await inAppBrowser.text()).toContain("Un saludo secreto");

    const response = await guest.goto(String(decoded?.data));
    expect(response?.status()).toBe(200);
    expect(await response?.headerValue("x-robots-tag")).toBe(
      "noindex, nofollow"
    );
    expect(await response?.headerValue("referrer-policy")).toBe("no-referrer");
    await expect(
      guest.getByRole("heading", { name: "Fiesta privada" })
    ).toBeVisible();
    await expect(guest.getByText("Un saludo secreto")).toBeVisible();
    await expect(
      guest.getByText("Todavía no hay regalos en esta lista.")
    ).toBeVisible();

    await button("Sustituir enlace").click();
    await expect(link).not.toHaveValue(url);
    expect((await guest.goto(String(decoded?.data)))?.status()).toBe(404);
    const replacement = await link.inputValue();
    expect((await guest.goto(replacement))?.status()).toBe(200);
    await guest.getByRole("link", { name: "English" }).click();
    await expect(guest.getByRole("heading", { name: "Gifts" })).toBeVisible();
    await button("Desactivar enlace").click();
    await expect(link).toHaveCount(0);
    await guest.goBack();
    await expect(guest.getByRole("heading", { name: "404" })).toBeVisible();
    await expect(guest.getByText("Un saludo secreto")).toHaveCount(0);
    expect((await guest.reload())?.status()).toBe(404);
    expect(
      (
        await guest.request.get(replacement, {
          headers: {
            "User-Agent": "WhatsApp/2.26",
            "Sec-Fetch-Mode": "navigate",
          },
        })
      ).status()
    ).toBe(404);
  } finally {
    await guest.close();
  }
});

async function addGift(
  page: Page,
  {
    name,
    price,
    currency,
    priority,
    image,
  }: {
    name: string;
    price: string;
    currency: string;
    priority: string;
    image?: boolean;
  }
) {
  await page.getByRole("button", { name: "Agregar regalo" }).click();
  await page.getByLabel("Nombre del regalo").fill(name);
  await page.getByLabel("Cantidad deseada").fill("2");
  await page.getByLabel("Precio estimado").fill(price);
  await page.getByLabel("Moneda").selectOption(currency);
  await page.getByLabel("Prioridad").selectOption(priority);
  const save = page.getByRole("button", { name: "Guardar regalo" });
  if (image) {
    await page.getByLabel("Imagen (JPG").setInputFiles({
      name: "regalo.png",
      mimeType: "image/png",
      buffer: await save.screenshot(),
    });
  }
  await save.click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
}

test("la galería bilingüe filtra los regalos y respeta el cierre, el archivo y la sorpresa", async ({
  page,
  browser,
  isMobile,
}) => {
  await editList(page, "Cumpleaños de Ana");
  await page.getByRole("button", { name: "Regalos", exact: true }).click();
  await addGift(page, {
    name: "Libro de recetas",
    price: "50",
    currency: "PEN",
    priority: "love",
    image: true,
  });
  await addGift(page, {
    name: "Curso de cocina",
    price: "75",
    currency: "USD",
    priority: "like",
  });
  await enableShare(page);
  const url = await page
    .getByLabel("Enlace privado", { exact: true })
    .inputValue();
  await expect(page.getByText("Disponible", { exact: true })).toHaveCount(0);

  const creator = await page.context().newPage();
  const guest = await browser.newPage({
    viewport: page.viewportSize(),
    isMobile,
    hasTouch: isMobile,
  });
  try {
    await creator.goto(url);
    await expect(
      creator.getByRole("heading", { name: "Libro de recetas" })
    ).toBeVisible();
    await expect(creator.getByText("Disponible", { exact: true })).toHaveCount(
      0
    );
    await expect(creator.getByRole("button", { name: reserveEs })).toHaveCount(
      0
    );

    await guest.goto(url);
    const book = guest
      .getByRole("article")
      .filter({ hasText: "Libro de recetas" });
    const course = guest
      .getByRole("article")
      .filter({ hasText: "Curso de cocina" });
    await expect(book).toContainText("PEN");
    await expect(course).toContainText("USD");
    await expect(book.getByRole("definition").first()).toHaveText("2");
    const reserve = book.getByRole("button", {
      name: "Reservar: Libro de recetas",
    });
    await reserve.click();
    await expect(guest.getByRole("dialog")).toContainText(
      "Apartaremos las unidades durante 15 minutos mientras confirmas tu correo."
    );
    await expect(guest.getByLabel("Tu nombre")).toBeVisible();
    await expect(guest.getByLabel("Tu correo")).toBeVisible();
    await expect(guest.getByLabel("Unidades para reservar")).toHaveAttribute(
      "max",
      "2"
    );
    await guest
      .getByRole("dialog")
      .getByRole("button", { name: "Cerrar" })
      .click();
    await expect(book.locator("img")).not.toHaveJSProperty("naturalWidth", 0);
    const image = new URL(
      String(await book.locator("img").getAttribute("src")),
      url
    );
    expect((await guest.request.get(image.href)).status()).toBe(200);

    await guest.getByLabel("Disponibilidad").selectOption("reserved");
    await expect(
      guest.getByText("Ningún regalo coincide con estos filtros.")
    ).toBeVisible();
    await guest.getByLabel("Disponibilidad").selectOption("available");
    await guest.getByLabel("Presupuesto máximo").fill("60");
    await expect(book).toBeVisible();
    await expect(course).toHaveCount(0);
    await guest.getByLabel("Moneda").selectOption("USD");
    await expect(book).toHaveCount(0);
    await guest.getByLabel("Presupuesto máximo").clear();
    await guest.getByLabel("Prioridad").selectOption("like");
    await expect(course).toBeVisible();
    await expect(book).toHaveCount(0);

    await guest.getByRole("link", { name: "English" }).click();
    await expect(guest.getByRole("heading", { name: "Gifts" })).toBeVisible();
    await expect(
      guest.getByRole("button", { name: "Reserve: Curso de cocina" })
    ).toBeVisible();

    await page.getByRole("button", { name: "Cerrar lista" }).click();
    await expect(
      page.getByRole("button", { name: "Reabrir lista" })
    ).toBeVisible();
    await guest.reload();
    await expect(
      guest.getByText("This list is closed. You can still browse the gifts.")
    ).toBeVisible();
    await expect(guest.getByRole("button", { name: reserveEn })).toHaveCount(0);
    await page.getByRole("button", { name: "Archivar lista" }).click();
    await expect(
      page.getByRole("button", { name: "Restaurar lista" })
    ).toBeVisible();
    expect((await guest.reload())?.status()).toBe(404);
    expect((await guest.request.get(image.href)).status()).toBe(404);
  } finally {
    await Promise.all([creator.close(), guest.close()]);
  }
});

test("personaliza la portada y el tema y los conserva en un borrador independiente", async ({
  page,
  browser,
  isMobile,
}) => {
  await editList(page, "Boda de Ana");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page
    .getByRole("combobox", { name: "Ocasión", exact: true })
    .selectOption("wedding");
  await page.getByLabel("Fecha").fill("2027-11-14");
  await page.getByLabel("Tema prediseñado").selectOption("christmas");
  await expect(page.getByLabel("Color de fondo")).toHaveValue("#edf8ed");
  await page.getByLabel("Color de fondo").fill("#cceaff");
  await page.getByLabel("Color de acento").fill("#193c70");

  const upload = button("Subir portada");
  const file = page.getByLabel("Subir imagen", { exact: false });
  await file.setInputFiles({
    name: "grande.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
  });
  await upload.click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "hasta 5 MB"
  );
  const photo = Buffer.alloc(5 * 1024 * 1024);
  (await upload.screenshot()).copy(photo);
  await file.setInputFiles({
    name: "boda.png",
    mimeType: "image/png",
    buffer: photo,
  });
  await page.evaluate(() => {
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = async (input: ImageBitmapSource) => {
      await new Promise<void>((resume) => {
        document.addEventListener("resume-cover-decode", () => resume(), {
          once: true,
        });
      });
      window.createImageBitmap = decode;
      return decode(input);
    };
  });
  await upload.click();
  await expect(button("Duplicar lista")).toBeDisabled();
  await expect(button("Vista previa")).toBeDisabled();
  await page.evaluate(() =>
    document.dispatchEvent(new Event("resume-cover-decode"))
  );
  await expect(button("Quitar portada personalizada")).toBeVisible();

  await button("Regalos").click();
  await addGift(page, {
    name: "Álbum",
    price: "60",
    currency: "PEN",
    priority: "love",
    image: true,
  });
  await enableShare(page);

  const color = "rgb(204, 234, 255)";
  const heading = page.getByRole("heading", { name: "Boda de Ana", level: 3 });
  await expect(heading.locator("../..")).toHaveCSS("background-color", color);
  const source = page.url();
  const url = await page
    .getByLabel("Enlace privado", { exact: true })
    .inputValue();
  const guest = await browser.newPage({
    viewport: page.viewportSize(),
    isMobile,
    hasTouch: isMobile,
  });
  try {
    await guest.goto(url);
    const title = guest.getByRole("heading", { name: "Boda de Ana", level: 1 });
    const themed = title.locator("../..");
    await expect(themed).toHaveCSS("background-color", color);
    await expect(themed).toHaveCSS("border-top-color", "rgb(25, 60, 112)");
    const sharedCover = themed.locator("img");
    await expect(sharedCover).not.toHaveJSProperty("naturalWidth", 0);
    const coverUrl = new URL(String(await sharedCover.getAttribute("src")), url)
      .href;
    const metadata = await guest.request.get(url, {
      headers: { "User-Agent": "WhatsApp/2.26", "Sec-Fetch-Mode": "navigate" },
    });
    expect(await metadata.text()).toContain(
      `property="og:image" content="${coverUrl}"`
    );

    await button("Duplicar lista").click();
    await expect(page).not.toHaveURL(source);
    await expect(page.getByLabel("Fecha")).toHaveValue("");
    await expect(page.getByLabel("Tema prediseñado")).toHaveValue("christmas");
    await expect(page.getByLabel("Color de fondo")).toHaveValue("#cceaff");
    await expect(button("Quitar portada personalizada")).toBeVisible();
    const copyCover = page.locator('img[src*="/cover/"]');
    await expect(copyCover).not.toHaveJSProperty("naturalWidth", 0);
    const privateCopyCover = new URL(
      String(await copyCover.getAttribute("src")),
      page.url()
    ).href;
    expect((await guest.request.get(privateCopyCover)).status()).toBe(404);

    await page.getByLabel("Nombre de la lista").fill("Otra boda");
    await button("Vista previa").click();
    await expect(button("Activar lista")).toBeEnabled();
    await expect(
      page.getByLabel("Enlace privado", { exact: true })
    ).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Álbum" })).toBeVisible();
    await expect(page.getByRole("article").locator("img")).not.toHaveJSProperty(
      "naturalWidth",
      0
    );

    await page.goto(source);
    await expect(
      page.getByRole("heading", { name: "Boda de Ana", level: 1 })
    ).toBeVisible();
    await button("Desactivar enlace").click();
    await expect(
      page.getByLabel("Enlace privado", { exact: true })
    ).toHaveCount(0);
    expect((await guest.request.get(coverUrl)).status()).toBe(404);
  } finally {
    await guest.close();
  }
});

test("guardar y quitar una lista usa el enlace vigente de la cuenta invitada", async ({
  page,
  browser,
}) => {
  await editList(page, "Graduación de Luz");
  await enableShare(page);
  const original = await page
    .getByLabel("Enlace privado", { exact: true })
    .inputValue();
  const guest = await browser.newPage({ viewport: page.viewportSize() });
  try {
    await guest.goto(original);
    await expect(
      guest.getByRole("heading", { name: "Graduación de Luz" })
    ).toBeVisible();
    const save = guest.getByRole("button", {
      name: "Guardar lista",
      exact: true,
    });
    await expect(save).toHaveCount(0);

    await guest.goto("/es/lists");
    await guest.getByRole("button", { name: "Google" }).click();
    await guest.getByRole("link", { name: "Mis listas" }).click();
    await guest.goto(original);
    await save.click();
    await guest
      .getByRole("link", { name: "Listas guardadas", exact: true })
      .click();
    await guest
      .getByRole("link", { name: "Graduación de Luz", exact: true })
      .click();
    await expect(
      guest.getByRole("heading", { name: "Graduación de Luz" })
    ).toBeVisible();
    await guest.getByRole("link", { name: "English" }).click();
    await guest.getByRole("link", { name: "Saved lists", exact: true }).click();
    await guest
      .getByRole("button", { name: "Remove from saved lists" })
      .click();
    await expect(
      guest.getByText("You haven’t saved any lists yet.")
    ).toBeVisible();

    await guest.goto(original);
    await save.click();
    await expect(
      guest.getByRole("button", { name: "Quitar de listas guardadas" })
    ).toBeVisible();
    await guest
      .getByRole("link", { name: "Listas guardadas", exact: true })
      .click();
    await expect(
      guest.getByRole("link", { name: "Graduación de Luz", exact: true })
    ).toBeVisible();
    await guest.getByRole("link", { name: "Mis listas", exact: true }).click();
    await expect(
      guest.getByRole("heading", { name: "Mis listas", exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Sustituir enlace" }).click();
    await expect(
      page.getByLabel("Enlace privado", { exact: true })
    ).not.toHaveValue(original);
    await guest.goBack();
    await expect(
      guest.getByText("Todavía no tienes listas guardadas.")
    ).toBeVisible();
    await expect(guest.getByText("Graduación de Luz")).toHaveCount(0);
    expect((await guest.goto(original))?.status()).toBe(404);
  } finally {
    await guest.close();
  }
});
