import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { expect, test, vi } from "vitest";
import messages from "@/i18n/es.json";
import { GiftForm } from "./gift-form";

function setup() {
  const user = userEvent.setup();
  const onAdd = vi.fn();
  render(
    <NextIntlClientProvider
      locale="es"
      messages={messages}
      timeZone="America/Lima"
    >
      <GiftForm onAdd={onAdd} />
    </NextIntlClientProvider>
  );
  return {
    user,
    onAdd,
    name: screen.getByRole("textbox", { name: "Nombre del regalo" }),
    submit: screen.getByRole("button", { name: "Agregar a la lista" }),
  };
}

test("un nombre en blanco mantiene el foco en el campo y explica cómo corregirlo", async () => {
  const { user, onAdd, name, submit } = setup();
  await user.type(name, "   ");
  await user.click(submit);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Escribe el nombre del regalo."
  );
  expect(name).toHaveFocus();
  expect(name).toHaveAccessibleDescription("Escribe el nombre del regalo.");
  expect(onAdd).not.toHaveBeenCalled();
});

test("agrega el regalo con una unidad por defecto y evita repetir el envío mientras carga", async () => {
  const { user, name, submit, onAdd } = setup();
  const pending = Promise.withResolvers<void>();
  onAdd.mockReturnValue(pending.promise);
  await user.type(name, "  Libro de cocina  ");
  await user.click(submit);
  expect(onAdd).toHaveBeenCalledWith({ name: "Libro de cocina", quantity: 1 });
  expect(submit).toBeDisabled();
  expect(submit).toHaveAccessibleName("Agregando…");
  pending.resolve();
  await screen.findByRole("button", { name: "Agregar a la lista" });
});
