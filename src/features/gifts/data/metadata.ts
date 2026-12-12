import type { DefaultTreeAdapterMap } from "parse5";
import { parse } from "parse5";
import { z } from "zod";

const offer = z.object({
  price: z.union([z.string(), z.number()]).optional(),
  priceCurrency: z.string().optional(),
});
const image = z.union([
  z.string(),
  z.object({ url: z.string() }).transform((value) => value.url),
]);
const product = z.object({
  "@type": z.union([
    z.literal("Product"),
    z.array(z.string()).refine((types) => types.includes("Product")),
  ]),
  name: z.string().nullish(),
  offers: z
    .union([offer, offer.array().transform((items) => items[0])])
    .optional()
    .catch(undefined),
  image: z
    .union([image, image.array().transform((items) => items[0])])
    .optional()
    .catch(undefined),
});
function readProduct(source: string) {
  try {
    const data = JSON.parse(source);
    for (const item of [data]
      .flat()
      .flatMap((value) => value?.["@graph"] ?? value)) {
      const result = product.safeParse(item);
      if (result.success) {
        return result.data;
      }
    }
  } catch {
    // Una tienda puede incluir otros bloques JSON-LD mal formados.
  }
}

const amount = /^\d{1,10}(?:\.\d{1,2})?$/u;
function* elements(html: string) {
  const stack: DefaultTreeAdapterMap["node"][] = [parse(html)];
  while (stack.length) {
    const node = stack.pop();
    if (!node) {
      break;
    }
    if ("childNodes" in node) {
      for (const child of node.childNodes.toReversed()) {
        stack.push(child);
      }
    }
    if (!("tagName" in node)) {
      continue;
    }
    yield node;
  }
}
function extract(html: string) {
  const tags = new Map<string, string>();
  let item: z.infer<typeof product> | undefined;
  for (const node of elements(html)) {
    const attrs = new Map(node.attrs.map((attr) => [attr.name, attr.value]));
    if (node.tagName === "meta") {
      const key = attrs.get("property") ?? attrs.get("name");
      const content = attrs.get("content");
      if (key && content && !tags.has(key)) {
        tags.set(key, content);
      }
    }
    if (
      node.tagName === "script" &&
      attrs.get("type") === "application/ld+json"
    ) {
      const [text] = node.childNodes;
      if (text && "value" in text) {
        item ??= readProduct(text.value);
      }
    }
  }
  return { item, tags };
}
export function metadata(html: string) {
  const { item, tags } = extract(html);
  const price = String(
    item?.offers?.price ??
      tags.get("product:price:amount") ??
      tags.get("og:price:amount") ??
      ""
  );
  const currency = (
    item?.offers?.priceCurrency ??
    tags.get("product:price:currency") ??
    tags.get("og:price:currency")
  )?.toUpperCase();
  return {
    name: (item?.name || tags.get("og:title"))?.trim().slice(0, 250),
    image: item?.image || tags.get("og:image"),
    ...((currency === "PEN" || currency === "USD") && amount.test(price)
      ? { price: Number(price), currency }
      : {}),
  };
}
