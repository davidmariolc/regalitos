import { z } from "zod";
import type { Gift, GiftPriority } from "../domain/gift";
import { giftSchema } from "../domain/gift";

export const samples = [
  { name: "headphones", quantity: 1, priority: "love" },
  { name: "camera", quantity: 1, priority: "like" },
  { name: "books", quantity: 2, priority: "nice" },
] as const satisfies readonly (Gift & { priority: GiftPriority })[];

export async function addDemoGift(gift: Gift, id: number) {
  // Simula la latencia de guardar para poder probar el estado de carga sin un servidor.
  await new Promise((resolve) => setTimeout(resolve, 450));
  return { ...gift, id };
}

const demoGifts = giftSchema.extend({ id: z.int().positive() }).array();
type DemoGift = Awaited<ReturnType<typeof addDemoGift>>;
const key = "regalitos.demo";

export function readDemoGifts(): DemoGift[] {
  try {
    return demoGifts.parse(JSON.parse(sessionStorage.getItem(key) ?? "[]"));
  } catch {
    return [];
  }
}

export function saveDemoGifts(gifts: DemoGift[]) {
  try {
    sessionStorage.setItem(key, JSON.stringify(gifts));
  } catch {
    // La demo sigue funcionando en memoria si el navegador bloquea el almacenamiento.
  }
}
