// @vitest-environment node

import sharp from "sharp";
import { expect, test, vi } from "vitest";
import { normalizeImage } from "./image";
import { importGift } from "./import";
import { metadata } from "./metadata";

test("completa el regalo desde Open Graph y las ofertas JSON-LD", () => {
  expect(
    metadata(`<meta content="Café &amp; té" property="og:title"><meta property="og:image" content="/foto">
 <script type="application/ld+json">{"@graph":[{"@type":"Product","offers":[{"price":"18.90","priceCurrency":"USD"}]}]}</script>`)
  ).toEqual({
    name: "Café & té",
    price: 18.9,
    currency: "USD",
    image: "/foto",
  });
});

test("acepta imágenes hasta 5 MB y descarta contenido falso o demasiado grande", async () => {
  const png = await sharp({
    create: { width: 3, height: 4, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const bytes = Buffer.alloc(5 * 1024 * 1024);
  png.copy(bytes);
  const valid = await normalizeImage(bytes);
  expect(await sharp(valid).metadata()).toMatchObject({
    format: "webp",
    width: 3,
    height: 4,
  });
  await expect(
    normalizeImage(Buffer.concat([bytes, Buffer.from("x")]))
  ).rejects.toThrow();
  await expect(normalizeImage(Buffer.from("<svg/>"))).rejects.toThrow();
  await expect(normalizeImage(png.subarray(0, 30))).rejects.toThrow();
});

const store = "https://shop.test";
const network = {
  resolve: async (host: string) =>
    host === "shop.test" ? "93.184.216.34" : "10.0.0.1",
  get: vi.fn((url: URL) => {
    if (url.pathname === "/redirect") {
      return Promise.resolve(Response.redirect("https://internal.test"));
    }
    return Promise.resolve(
      new Response(
        '<meta property="og:title" content="Libro"><meta property="og:image" content="https://internal.test/img">'
      )
    );
  }),
};
test("rechaza destinos internos y vuelve a validar las redirecciones y las imágenes", async () => {
  for (const link of [
    "file:///etc",
    "https://ana@shop.test",
    "http://127.1",
    "https://[::1]",
    "https://internal.test",
    "https://shop.test:9000",
  ]) {
    // biome-ignore lint/performance/noAwaitInLoops: Se comprueba que ningún destino llegue al transporte.
    expect(await importGift(link, network)).toBeNull();
  }
  expect(network.get).not.toHaveBeenCalled();
  expect(await importGift(`${store}/redirect`, network)).toBeNull();
  expect(await importGift(store, network)).toEqual({ name: "Libro" });
  expect(network.get).toHaveBeenCalledTimes(2);
});

test("devuelve el control al formulario si faltan datos, falla la tienda o se supera el límite", async () => {
  const { resolve } = network;
  const responses = [
    "<script type='application/ld+json'>{</script>",
    `<meta property="og:title" content="Libro">${"x".repeat(1024 * 1024)}`,
  ];
  await Promise.all(
    responses.map(async (body) => {
      expect(
        await importGift(store, {
          resolve,
          get: async () => new Response(body),
        })
      ).toBeNull();
    })
  );
  expect(
    await importGift(store, {
      resolve,
      get: async () => new Response(null, { status: 503 }),
    })
  ).toBeNull();
  const controller = new AbortController();
  const timer = vi
    .spyOn(AbortSignal, "timeout")
    .mockReturnValue(controller.signal);
  try {
    const pending = importGift(store, {
      resolve: () => new Promise(() => undefined),
      get: network.get,
    });
    controller.abort();
    expect(await pending).toBeNull();
  } finally {
    timer.mockRestore();
  }
});

test("recupera la imagen relativa y el nombre de Product sin inventar moneda", async () => {
  const photo = await sharp({
    create: { width: 4, height: 4, channels: 3, background: "blue" },
  })
    .png()
    .toBuffer();
  const result = await importGift(store, {
    resolve: network.resolve,
    get: async (url) =>
      url.pathname === "/img"
        ? new Response(new Uint8Array(photo))
        : new Response(
            `<script type="application/ld+json">{"@type":"Product","name":"Viaje","image":["/img"],"offers":{"price":5,"priceCurrency":"EUR"}}</script>`
          ),
  });
  expect(result?.name).toBe("Viaje");
  expect(result?.photo?.length).toBeGreaterThan(0);
  expect(result?.price).toBeUndefined();
});

test("el precio estimado y la moneda proceden de una misma oferta", () => {
  expect(
    metadata(`<meta property="product:price:amount" content="75">
 <meta property="product:price:currency" content="PEN">
 <script type="application/ld+json">{"@type":"Product","offers":{"price":"20"}}</script>`)
  ).toMatchObject({ price: 75, currency: "PEN" });
});
