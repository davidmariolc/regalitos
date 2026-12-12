import { expect, test } from "@playwright/test";

test("el invitado puede ver la demo pero necesita Google para administrar la cuenta", async ({
  page,
}) => {
  await page.goto("/es");
  await expect(
    page.getByRole("heading", { name: "Mi cumpleaños" })
  ).toBeVisible();
  await page.getByRole("link", { name: "Mi cuenta" }).click();
  await expect(page).toHaveURL("/es/login");
  await expect(
    page.getByRole("button", { name: "Continuar con Google" })
  ).toBeVisible();
  await page.getByRole("link", { name: "English" }).click();
  await expect(
    page.getByRole("button", { name: "Continue with Google" })
  ).toBeVisible();
});

test("el creador puede reintentar después de cancelar Google y cerrar la sesión", async ({
  page,
}) => {
  await page.goto(
    "/es/auth/callback?error=access_denied&error_description=private-data#error_description=private-data"
  );
  await expect(page).toHaveURL("/es/login?status=cancelled#main");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Cancelaste"
  );
  await expect(page.locator("body")).not.toContainText("private-data");
  await page.getByRole("button", { name: "Continuar con Google" }).click();
  await expect(page.getByText("ana@example.test")).toBeVisible();
  const previousCookies = await page.context().cookies();
  await page.reload();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL("/es");
  await page.context().addCookies(previousCookies);
  await page.goto("/es/account");
  await expect(page).toHaveURL("/es/login");
});

test("el creador puede cancelar la eliminación y confirmarla explícitamente", async ({
  page,
}) => {
  await page.goto("/en/account");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByText("ana@example.test")).toBeVisible();
  const remove = page.getByRole("link", { name: "Delete account" });
  await remove.click();
  await page.getByRole("link", { name: "Cancel" }).click();
  await expect(page.getByText("ana@example.test")).toBeVisible();
  await remove.click();
  await page
    .getByRole("button", { name: "Permanently delete my account" })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "Your account has been deleted"
  );
  await page.goto("/en/account");
  await expect(page).toHaveURL("/en/login");
});

test("un código inválido no revela datos ni permite elegir la redirección", async ({
  page,
}) => {
  await page.goto(
    "/en/auth/callback?code=private-code&next=https://example.org"
  );
  await expect(page).toHaveURL("/en/login?status=failed#main");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "We couldn’t sign you in"
  );
  await expect(page.locator("body")).not.toContainText("private");
});
