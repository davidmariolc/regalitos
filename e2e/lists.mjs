import { randomUUID } from "node:crypto";

const gifts = new Map();
const lists = new Map();

export async function listRequest(request, response, params, user) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
  }
  const values = body ? JSON.parse(body) : {};
  const id = params.get("id")?.slice(3);
  if (request.url.startsWith("/rest/v1/gifts")) {
    giftRequest({ request, response, params, user, id, values });
    return;
  }
  const mine = [...lists.values()].filter((row) => row.creator_id === user.id);
  let rows = mine.filter((row) => !id || id === row.id);
  if (
    values.status === "active" &&
    mine.filter((row) => row.status === "active").length >= 20
  ) {
    response.writeHead(400).end(
      JSON.stringify({
        code: "P0001",
        message: "active_limit",
        details: null,
        hint: null,
      })
    );
    return;
  }
  if (request.method === "POST") {
    const row = {
      id: randomUUID(),
      creator_id: user.id,
      mode: "self",
      mode_locked: false,
      occasion: "birthday",
      event_date: null,
      description: "",
      welcome: "",
      cover: "none",
      status: "draft",
      archived_from: null,
      step: "customize",
      ...values,
    };
    lists.set(row.id, row);
    rows = [row];
  }
  if (request.method === "PATCH") {
    for (const row of rows) {
      if (values.status) {
        row.archived_from = values.status === "archived" ? row.status : null;
      }
      Object.assign(row, values);
    }
  }
  if (request.method === "DELETE") {
    for (const row of rows) {
      lists.delete(row.id);
    }
  }
  const single = request.headers.accept?.includes("vnd.pgrst.object");
  response.end(JSON.stringify(single ? rows[0] : rows));
}

function giftRequest({ request, response, params, user, id, values }) {
  const list = params.get("list_id")?.slice(3) ?? values.list_id;
  let rows = [...gifts.values()].filter(
    (row) =>
      lists.get(row.list_id)?.creator_id === user.id &&
      (!list || row.list_id === list) &&
      (!id || id === row.id)
  );
  if (request.method === "POST" && lists.get(list)?.creator_id === user.id) {
    const gift = { id: randomUUID(), ...values };
    gifts.set(gift.id, gift);
    rows = [gift];
  }
  for (const gift of rows) {
    if (request.method === "PATCH") {
      Object.assign(gift, values);
    }
    if (request.method === "DELETE") {
      gifts.delete(gift.id);
    }
  }
  response.end(
    JSON.stringify(
      request.headers.accept?.includes("vnd.pgrst.object") ? rows[0] : rows
    )
  );
}
