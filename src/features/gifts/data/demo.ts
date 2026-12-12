import type { Gift } from "../domain/gift";

export const samples = [
  { name: "headphones", quantity: 1, priority: "love" },
  { name: "camera", quantity: 1, priority: "like" },
  { name: "books", quantity: 2, priority: "nice" },
] as const;

export async function addDemoGift(gift: Gift) {
  // Simula la latencia de guardar para poder probar el estado de carga sin un servidor.
  await new Promise((resolve) => setTimeout(resolve, 450));
  return { ...gift, id: crypto.randomUUID() };
}
