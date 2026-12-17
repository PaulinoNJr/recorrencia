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
