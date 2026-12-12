import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { Readable } from "node:stream";
import ipaddr from "ipaddr.js";
import { maxImageBytes } from "../domain/gift";
import { normalizeImage } from "./image";
import { metadata } from "./metadata";

// Conservamos Host y SNI, pero fijamos la IP validada sin resolver DNS otra vez.
function get(url: URL, address: string, signal: AbortSignal) {
  const transport = url.protocol === "https:" ? https : http;
  return new Promise<Response>((resolve, reject) => {
    transport
      .get(
        url,
        {
          signal,
          agent: false,
          family: 4,
          lookup: (_host, _options, done) => done(null, address, 4),
        },
        (response) => {
          const status = response.statusCode ?? 500;
          const { location } = response.headers;
          if (status !== 200) {
            response.destroy();
            if (status >= 300 && status < 400 && location) {
              resolve(new Response(null, { status, headers: { location } }));
            } else {
              reject(new Error("download"));
            }
            return;
          }
          resolve(
            new Response(Readable.toWeb(response) as ReadableStream<Uint8Array>)
          );
        }
      )
      .on("error", reject);
  });
}
const internet = {
  get,
  resolve: async (host: string) => (await lookup(host, { family: 4 })).address,
};

async function download(
  url: URL,
  limit: number,
  signal: AbortSignal,
  network: typeof internet,
  hops = 0
): Promise<{ url: URL; bytes: Buffer }> {
  if (
    hops > 3 ||
    url.href.length > 4096 ||
    url.port ||
    url.username ||
    url.password ||
    !["http:", "https:"].includes(url.protocol) ||
    url.hostname.startsWith("[")
  ) {
    throw new Error("destination");
  }
  const address = isIP(url.hostname)
    ? url.hostname
    : await network.resolve(url.hostname);
  signal.throwIfAborted();
  if (ipaddr.IPv4.parse(address).range() !== "unicast") {
    throw new Error("address");
  }
  const response = await network.get(url, address, signal);
  const location = response.headers.get("location");
  if (response.status >= 300 && response.status < 400 && location) {
    await response.body?.cancel();
    return download(new URL(location, url), limit, signal, network, hops + 1);
  }
  if (!(response.ok && response.body)) {
    throw new Error("download");
  }
  let remaining = limit;
  const chunks: Buffer[] = [];
  for await (const chunk of Readable.fromWeb(
    response.body as import("node:stream/web").ReadableStream<Uint8Array>
  )) {
    remaining -= chunk.length;
    if (remaining < 0) {
      throw new Error("size");
    }
    chunks.push(chunk);
  }
  return { url, bytes: Buffer.concat(chunks) };
}

async function readGift(
  link: string,
  network: typeof internet,
  signal: AbortSignal
) {
  const page = await download(new URL(link), 1024 * 1024, signal, network);
  const { image, ...details } = metadata(page.bytes.toString());
  if (image) {
    try {
      const photo = await download(
        new URL(image, page.url),
        maxImageBytes,
        signal,
        network
      );
      const bytes = await normalizeImage(photo.bytes);
      return { ...details, photo: new Uint8Array(bytes) };
    } catch {
      // Una imagen ausente o inválida no descarta los demás campos.
    }
  }
  return details.name || details.price !== undefined
    ? { ...details, photo: undefined }
    : null;
}

export function importGift(link: string, network = internet) {
  const signal = AbortSignal.timeout(6000);
  return Promise.race([
    readGift(link, network, signal).catch(() => null),
    new Promise<null>((resolve) =>
      signal.addEventListener("abort", () => resolve(null), { once: true })
    ),
  ]);
}
