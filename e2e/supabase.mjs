// Contrato HTTP mínimo de Supabase Auth. El SDK y el intercambio PKCE son reales.
import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { listRequest, shareRequest } from "./lists.mjs";
import { storage } from "./storage.mjs";

const sessions = new Map();
const codes = new Map();
const signedOut = new Map();

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

async function exchange(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
  }
  const { auth_code: code, code_verifier: verifier } = JSON.parse(body);
  const challenge = codes.get(code);
  codes.delete(code);
  if (
    !verifier ||
    challenge !== createHash("sha256").update(verifier).digest("base64url")
  ) {
    return null;
  }
  const user = {
    id: randomUUID(),
    email: "ana@example.test",
    app_metadata: { provider: "google" },
    user_metadata: {},
    aud: "authenticated",
    created_at: new Date().toISOString(),
  };
  const header = encode({ alg: "HS256", typ: "JWT" });
  const claims = encode({
    sub: user.id,
    exp: Math.floor(Date.now() / 1000) + 3600,
  });
  const token = `${header}.${claims}.c2ln`;
  sessions.set(token, user);
  return {
    access_token: token,
    refresh_token: randomUUID(),
    expires_in: 3600,
    token_type: "bearer",
    user,
  };
}

function isGoogleRequest(pathname, searchParams) {
  return (
    pathname === "/auth/v1/authorize" &&
    searchParams.get("provider") === "google" &&
    searchParams.get("code_challenge_method") === "s256"
  );
}

createServer(async (request, response) => {
  const { pathname, searchParams } = new URL(
    request.url,
    "http://127.0.0.1:3101"
  );
  const token = request.headers.authorization?.slice(7);
  response.setHeader("Content-Type", "application/json");
  if (pathname.startsWith("/storage/")) {
    return storage(request, response, pathname, sessions.get(token));
  }
  if (pathname === "/") {
    response.end("{}");
    return;
  }
  if (isGoogleRequest(pathname, searchParams)) {
    const callback = new URL(searchParams.get("redirect_to"));
    const code = randomUUID();
    codes.set(code, searchParams.get("code_challenge"));
    callback.searchParams.set("code", code);
    response.writeHead(302, { Location: callback.href }).end();
    return;
  }
  if (
    pathname === "/auth/v1/token" &&
    searchParams.get("grant_type") === "pkce"
  ) {
    const session = await exchange(request);
    if (session) {
      response.end(JSON.stringify(session));
      return;
    }
  }
  if (
    ["/rest/v1/gift_lists", "/rest/v1/gifts"].includes(pathname) &&
    sessions.has(token)
  ) {
    await listRequest(request, response, searchParams, sessions.get(token));
    return;
  }
  if (pathname.startsWith("/rest/v1/rpc/")) {
    await shareRequest(
      request,
      response,
      pathname.split("/").at(-1),
      sessions.get(token)
    );
    return;
  }
  handleSession({ request, response, pathname, token, searchParams });
}).listen(3101, "127.0.0.1");
function handleSession({ request, response, pathname, token, searchParams }) {
  if (pathname === "/auth/v1/user" && sessions.has(token)) {
    response.end(JSON.stringify(sessions.get(token)));
    return;
  }
  if (pathname === "/auth/v1/logout" && sessions.has(token)) {
    const user = sessions.get(token);
    sessions.delete(token);
    if (searchParams.get("scope") === "global") {
      signedOut.set(`/auth/v1/admin/users/${user.id}`, user);
    }
    response.writeHead(204).end();
    return;
  }
  if (request.headers.apikey === "test-secret" && signedOut.has(pathname)) {
    if (request.method === "GET") {
      response.end(JSON.stringify(signedOut.get(pathname)));
      return;
    }
    if (request.method === "DELETE") {
      signedOut.delete(pathname);
      response.end("{}");
      return;
    }
  }
  response.writeHead(401).end(JSON.stringify({ msg: "private-data" }));
}
