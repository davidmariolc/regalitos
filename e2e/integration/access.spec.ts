import { randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { RealtimeChannel } from "@supabase/supabase-js";
import sharp from "sharp";
import { guestClient, signInCreator } from "./fixtures";

const uuid = /^[a-f0-9-]{36}$/u;
const sharePattern = /\/share\/[a-f0-9-]{36}$/u;

function join(channel: RealtimeChannel) {
  return new Promise<string>((resolve) => {
    channel.subscribe((status) => resolve(status), 8000);
  });
}

test("PostgREST, Storage y Realtime aplican permisos y dos invitados no reservan la última unidad", async ({
  page,
}, testInfo) => {
  const creator = await signInCreator(
    `${testInfo.project.name}-creator`,
    page.context()
  );
  const other = await signInCreator(`${testInfo.project.name}-other`);
  const guest = guestClient();
  try {
    await page.goto("/es/lists");
    await page.getByRole("button", { name: "Crear lista" }).click();
    await page.getByLabel("Nombre de la lista").fill("Cumpleaños privado");
    await page.getByRole("button", { name: "Regalos", exact: true }).click();
    await page.getByRole("button", { name: "Agregar regalo" }).click();
    await page.getByLabel("Nombre del regalo").fill("Libro");
    const side = 1300;
    const photo = await sharp(randomBytes(side * side * 3), {
      raw: { width: side, height: side, channels: 3 },
    })
      .png()
      .toBuffer();
    expect(photo.length).toBeGreaterThan(4_500_000);
    expect(photo.length).toBeLessThanOrEqual(5 * 1024 * 1024);
    await page.getByLabel("Imagen (JPG, PNG o WebP hasta 5 MB)").setInputFiles({
      name: "libro.png",
      mimeType: "image/png",
      buffer: photo,
    });
    await page.getByRole("button", { name: "Guardar regalo" }).click();
    await expect(page.getByText("Libro", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Vista previa" }).click();
    await page.getByRole("button", { name: "Activar lista" }).click();
    await page.getByRole("button", { name: "Generar enlace privado" }).click();
    const link = page.getByLabel("Enlace privado", { exact: true });
    await expect(link).toHaveValue(sharePattern);
    const shared = await link.inputValue();
    const token = new URL(shared).pathname.split("/").at(-1);
    const { data: gift, error } = await creator
      .from("gifts")
      .select("id, list_id, image_id")
      .eq("list_id", new URL(page.url()).pathname.split("/").at(-1))
      .single();
    expect(error).toBeNull();
    const { id, list_id, image_id } = gift ?? {};
    expect(image_id).toBeTruthy();
    const path = `${list_id}/${image_id}.webp`;
    const storage = (client: typeof guest) =>
      client.storage.from("gift-images");

    expect(
      await other.from("gift_lists").select("id").eq("id", list_id)
    ).toMatchObject({
      error: null,
      data: [],
    });
    expect(
      await other
        .from("gifts")
        .update({ name: "Ajeno" })
        .eq("id", id)
        .select("id")
    ).toMatchObject({
      error: null,
      data: [],
    });
    expect((await guest.from("gifts").select("id")).error).toBeTruthy();
    expect((await storage(creator).createSignedUrl(path, 30)).error).toBeNull();
    expect((await storage(other).createSignedUrl(path, 30)).error).toBeTruthy();
    expect((await storage(guest).download(path)).error).toBeTruthy();
    expect(
      (
        await storage(creator).upload(
          `${list_id}/${randomUUID()}.webp`,
          photo,
          {
            contentType: "image/webp",
          }
        )
      ).error
    ).toBeTruthy();

    const request = guestClient();
    const recipient = guestClient();
    const competing = guestClient();
    const image = `${shared}/image/${id}`;
    const response = await fetch(image);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("cache-control")).toBe("private, no-store");

    const channel = guest.channel(`reservations:${token}`, {
      config: { private: true },
    });
    const notifications: unknown[] = [];
    channel.on("broadcast", { event: "changed" }, (event) =>
      notifications.push(event.payload)
    );
    const unknown = guest.channel(`reservations:${randomUUID()}`, {
      config: { private: true },
    });
    expect(await join(channel)).toBe("SUBSCRIBED");
    expect(await join(unknown)).toBe("CHANNEL_ERROR");

    function requestUnit(client: typeof guest, guestName: string) {
      return client.rpc("request_gift_reservation", {
        token,
        gift: id,
        guest_name: guestName,
        guest_email: `${guestName}-${randomUUID()}@example.test`,
        units: 1,
        language_code: "es",
      });
    }
    const attempts = await Promise.all([
      requestUnit(request, "luis"),
      requestUnit(competing, "eva"),
    ]);
    expect(attempts.map(({ error: failure }) => failure)).toEqual([null, null]);
    expect(attempts.map(({ data }) => data.status).sort()).toEqual([
      "pending",
      "unavailable",
    ]);
    await expect
      .poll(() => notifications, { timeout: 8000 })
      .toEqual([{ id: expect.stringMatching(uuid) }]);

    await page.getByRole("button", { name: "Desactivar enlace" }).click();
    await expect(link).toHaveCount(0);
    const revoked = recipient.channel(`reservations:${token}`, {
      config: { private: true },
    });
    try {
      expect(await join(revoked)).toBe("CHANNEL_ERROR");
      expect((await fetch(image)).status).toBe(404);
      expect(
        await recipient.rpc("shared_list_gallery", { token })
      ).toMatchObject({ data: null, error: null });
    } finally {
      await recipient.removeAllChannels();
    }
  } finally {
    await guest.removeAllChannels();
  }
});
