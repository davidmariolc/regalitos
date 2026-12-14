import { buffer, json } from "node:stream/consumers";

const files = new Map();
const unavailable = new Set();
const bucket = "/storage/v1/object/gift-images";
const signed = "/storage/v1/object/sign/gift-images";

export async function storage(request, response, pathname, user) {
  const admin = request.headers.apikey === "test-secret";
  if (pathname === "/storage/test/availability" && request.method === "POST") {
    const { list, available } = await json(request);
    if (available) {
      unavailable.delete(list);
    } else {
      unavailable.add(list);
    }
    response.writeHead(204).end();
    return;
  }
  if (pathname === signed && user) {
    const { paths } = await json(request);
    response.end(
      JSON.stringify(
        paths.map((path) => ({
          path,
          error: null,
          signedURL: `/object/sign/gift-images/${path}?token=test`,
        }))
      )
    );
    return;
  }
  if (pathname.startsWith(`${signed}/`)) {
    return readFile(response, pathname.slice(signed.length + 1));
  }
  if (admin && request.method === "GET" && pathname.startsWith(`${bucket}/`)) {
    return readFile(response, pathname.slice(bucket.length + 1));
  }
  if (
    admin &&
    request.method === "POST" &&
    pathname === "/storage/v1/object/copy"
  ) {
    return copyFile(request, response);
  }
  if (admin && request.method === "POST") {
    const path = pathname.slice(bucket.length + 1);
    const [list] = path.split("/");
    if (unavailable.has(list)) {
      response
        .writeHead(503)
        .end(JSON.stringify({ message: "Storage unavailable" }));
      return;
    }
    files.set(path, await buffer(request));
    response.end(JSON.stringify({ Key: `gift-images/${path}` }));
    return;
  }
  if (admin && request.method === "DELETE") {
    const { prefixes } = await json(request);
    for (const path of prefixes) {
      files.delete(path);
    }
    response.end("[]");
    return;
  }
  response.writeHead(403).end();
}

function readFile(response, path) {
  const bytes = files.get(path);
  response
    .writeHead(bytes ? 200 : 404, { "Content-Type": "image/webp" })
    .end(bytes);
}

async function copyFile(request, response) {
  const { sourceKey, destinationKey } = await json(request);
  const bytes = files.get(sourceKey);
  if (!bytes) {
    response.writeHead(404).end(JSON.stringify({ message: "Image not found" }));
    return;
  }
  files.set(destinationKey, bytes);
  response.end(JSON.stringify({ Key: destinationKey }));
}
