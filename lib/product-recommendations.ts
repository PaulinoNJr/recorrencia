import type { Product, SubscriptionItem } from "@/types";

const complements: Record<string, string[]> = {
  leite: ["pao", "cafe", "ovos"],
  cafe: ["leite", "pao"],
  pao: ["leite", "ovos", "cafe"],
  ovos: ["pao", "leite"],
  feijao: ["oleo", "ovos"],
  oleo: ["feijao", "ovos"],
};

export const recommendationScore = (product: Product, items: SubscriptionItem[]) =>
  items.reduce((value, item) => value + (complements[item.productId]?.includes(product.id) ? 2 : 0), 0);
