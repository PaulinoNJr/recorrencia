import type { Subscription } from "@/types";
import { validSubscriptionDelivery } from "./delivery-date";
import { addDays } from "./utils";

export function preferredDeliveryWeekday(subscriptions: Subscription[], today: string): number | null {
  const deliveries = new Map<string, string>();
  for (const subscription of subscriptions) {
    for (const delivery of subscription.history) {
      if (delivery.status !== "Pedido entregue" || delivery.date > today || !validSubscriptionDelivery(delivery.date, delivery.date)) continue;
      // Split subscriptions retain the same order history; count each order once.
      deliveries.set(`${subscription.originId ?? subscription.id}:${delivery.id}:${delivery.date}`, delivery.date);
    }
  }
  const recent = [...deliveries.values()].sort().reverse().slice(0, 12);
  const counts = Array<number>(7).fill(0);
  for (const date of recent) counts[new Date(`${date}T12:00:00Z`).getUTCDay()]++;
  const most = Math.max(...counts);
  return most >= 2 && most > recent.length / 2 ? counts.indexOf(most) : null;
}

export function suggestedDeliveryDate(date: string, weekday: number | null, today: string): string | null {
  if (weekday === null || !Number.isInteger(weekday) || weekday < 0 || weekday > 6 || !validSubscriptionDelivery(date, today)) return null;
  const currentDay = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (currentDay === weekday) return null;
  const forward = (weekday - currentDay + 7) % 7;
  let suggestion = addDays(date, forward <= 3 ? forward : forward - 7);
  if (suggestion < today) suggestion = addDays(suggestion, 7);
  return suggestion;
}
