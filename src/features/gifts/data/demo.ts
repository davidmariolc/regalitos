import type { DemoGift, Gift, GiftPriority } from "../domain/gift";
import { demoGifts } from "../domain/gift";

export const samples = [
  { name: "headphones", quantity: 1, priority: "love" },
  { name: "camera", quantity: 1, priority: "like" },
  { name: "books", quantity: 2, priority: "nice" },
] as const satisfies readonly (Gift & { priority: GiftPriority })[];

export async function addDemoGift(gift: Gift, id: number) {
  // El cambio de idioma puede desmontar la página antes de terminar la espera.
  const saved = { ...gift, id };
  saveDemoGifts([saved, ...readDemoGifts()]);
  await new Promise((resolve) => setTimeout(resolve, 450));
  return saved;
}

const key = "regalitos.demo";

export function readDemoGifts(): DemoGift[] {
  try {
    return demoGifts.parse(JSON.parse(sessionStorage.getItem(key) ?? "[]"));
  } catch {
    return [];
  }
}

function saveDemoGifts(gifts: DemoGift[]) {
  try {
    sessionStorage.setItem(key, JSON.stringify(gifts));
  } catch {
    // La demo sigue funcionando en memoria si el navegador bloquea el almacenamiento.
  }
}
