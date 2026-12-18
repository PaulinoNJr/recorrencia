import type { DeliveryAdjustment, Frequency, PrototypeState } from "@/types";
import { planRecurringDeliveries, RecurringDelivery } from "./recurring-deliveries";
import { validSubscriptionDelivery } from "./delivery-date";
import { addDays } from "./utils";
import { FREQUENCY_DAYS } from "./frequency";
import { products } from "@/data/products";

export const PRE_DELIVERY_NOTICE_DAYS = 5;
export type DeliveryIdentity = Pick<DeliveryAdjustment, "subscriptionId" | "frequency" | "scheduledDate">;
export const sameDelivery = (a: DeliveryIdentity, b: DeliveryIdentity) => a.subscriptionId === b.subscriptionId && a.frequency === b.frequency && a.scheduledDate === b.scheduledDate;
export const deliveryReviewHref = (delivery: DeliveryIdentity) => `/minhas-assinaturas/${encodeURIComponent(delivery.subscriptionId)}/proxima-entrega?ciclo=${encodeURIComponent(delivery.frequency)}&ocorrencia=${encodeURIComponent(delivery.scheduledDate)}`;
export const lastAdjustmentDate = (delivery: DeliveryIdentity) => addDays(delivery.scheduledDate, FREQUENCY_DAYS[delivery.frequency] - 1);

export function reviewDelivery(state: PrototypeState, subscriptionId: string, today: string, frequency?: Frequency, scheduledDate?: string): RecurringDelivery | undefined {
  if (scheduledDate && !validSubscriptionDelivery(scheduledDate, scheduledDate)) return undefined;
  // A skipped notice remains reviewable so the participant can undo that skip.
  const adjustments = state.deliveryAdjustments?.map((adjustment) => adjustment.subscriptionId === subscriptionId && adjustment.frequency === frequency && adjustment.scheduledDate === scheduledDate ? { ...adjustment, skipped: false } : adjustment);
  return planRecurringDeliveries(state.subscriptions, today, undefined, undefined, state.deliveryConsolidations, adjustments).find((delivery) =>
    delivery.subscriptionId === subscriptionId && (!frequency || delivery.frequency === frequency) && (!scheduledDate || delivery.scheduledDate === scheduledDate),
  );
}

export function changeDelivery(state: PrototypeState, identity: DeliveryIdentity, patch: Partial<Omit<DeliveryAdjustment, keyof DeliveryIdentity>>, today: string): PrototypeState {
  const delivery = reviewDelivery(state, identity.subscriptionId, today, identity.frequency, identity.scheduledDate);
  if (!delivery) return state;
  if (patch.date !== undefined && (!validSubscriptionDelivery(patch.date, today) || patch.date > lastAdjustmentDate(identity))) return state;
  if (patch.addressId !== undefined && !state.addresses.some((address) => address.id === patch.addressId)) return state;
  if (patch.paymentId !== undefined && !state.payments.some((payment) => payment.id === patch.paymentId)) return state;
  if (patch.period !== undefined && !["08h às 12h", "12h às 18h", "18h às 21h"].includes(patch.period)) return state;
  if (patch.items && (!patch.items.length || patch.items.some((item) => !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99 || !products.some((product) => product.id === item.productId)) || new Set(patch.items.map((item) => item.productId)).size !== patch.items.length)) return state;
  const previous = state.deliveryAdjustments?.find((adjustment) => sameDelivery(adjustment, identity));
  const adjustment: DeliveryAdjustment = {
    ...previous, ...identity, ...patch,
    ...(patch.items ? { items: patch.items.map((item) => ({ ...item, frequency: identity.frequency, skipOnce: false })) } : {}),
  };
  return { ...state, deliveryAdjustments: [...(state.deliveryAdjustments ?? []).filter((item) => !sameDelivery(item, identity)), adjustment] };
}

export type RecommendationScope = "delivery" | "subscription";

// Both choices include this occurrence; only the explicit subscription choice changes the base.
export function addDeliveryRecommendation(state: PrototypeState, identity: DeliveryIdentity, productId: string, scope: RecommendationScope, today: string): PrototypeState {
  const delivery = reviewDelivery(state, identity.subscriptionId, today, identity.frequency, identity.scheduledDate);
  const subscription = state.subscriptions.find((item) => item.id === identity.subscriptionId);
  const product = products.find((item) => item.id === productId && item.id !== "substituto" && item.eligible && item.stock > 0);
  if (!delivery || !subscription || !product || state.deliveryAdjustments?.some((item) => sameDelivery(item, identity) && item.skipped)) return state;
  const currentItem = delivery.items.find((item) => item.productId === productId);
  const inSubscription = subscription.items.some((item) => item.productId === productId && item.frequency === identity.frequency);
  if (scope === "delivery" ? currentItem : inSubscription) return state;
  const item = { productId, quantity: currentItem?.quantity ?? 1, frequency: identity.frequency };
  if (item.quantity > product.stock || item.quantity > 99) return state;
  const next = currentItem ? state : changeDelivery(state, identity, { items: [...delivery.items, item] }, today);
  if (scope === "delivery") return next;
  return {
    ...next,
    subscriptions: next.subscriptions.map((entry) => entry.id === subscription.id ? {
      ...entry, items: [...entry.items, item],
      events: [`${product.name} adicionado à recorrência (${identity.frequency}): nesta entrega e nos próximos ciclos.`, ...entry.events],
    } : entry),
    // Preserve each occurrence's edits while including the new recurring product.
    deliveryAdjustments: next.deliveryAdjustments?.map((adjustment) =>
      adjustment.subscriptionId === identity.subscriptionId && adjustment.frequency === identity.frequency &&
      (adjustment.date ?? adjustment.scheduledDate) >= today && adjustment.items && !adjustment.items.some((entry) => entry.productId === productId)
        ? { ...adjustment, items: [...adjustment.items, item] } : adjustment),
  };
}
