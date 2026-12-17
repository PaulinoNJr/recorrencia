import type { DeliveryAdjustment, DeliveryConsolidation, Frequency, Subscription, SubscriptionItem } from "@/types";
import { FREQUENCY_DAYS } from "./frequency";
import { validSubscriptionDelivery } from "./delivery-date";
import { subscriptionCycles } from "./subscription-cycles";
import { addDays, total } from "./utils";
import { recurringFreightCents, FREE_FREIGHT_MINIMUM_CENTS } from "./recurring-freight";
export { RECURRING_FREIGHT_CENTS, FREE_FREIGHT_MINIMUM_CENTS, recurringFreightCents } from "./recurring-freight";

export const CONSOLIDATION_WINDOW_DAYS = 3;

const dayDifference = (from: string, to: string) => (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000;
const memberKey = (id: string, frequency: Frequency, date: string) => `${id}:${frequency}:${date}`;

export interface RecurringDelivery {
  subscriptionId: string;
  name: string;
  frequency: Frequency;
  addressId: string;
  paymentId: string;
  scheduledDate: string;
  originalPeriod: string;
  date: string;
  period: string;
  items: SubscriptionItem[];
  consolidationId?: string;
  sharedFreight?: boolean;
  productsCents: number;
  freightCents: number;
  totalCents: number;
  paymentPending: boolean;
}

function validConsolidations(subscriptions: Subscription[], consolidations: DeliveryConsolidation[], today: string, adjustments: DeliveryAdjustment[]) {
  return consolidations.flatMap((group) => {
    if (group.members.length < 2 || new Set(group.members.map((member) => memberKey(member.subscriptionId, member.frequency, member.originalDate))).size !== group.members.length || !validSubscriptionDelivery(group.date, group.date)) return [];
    const members = group.members.filter((member) => {
      const subscription = subscriptions.find((item) => item.id === member.subscriptionId);
      if (!subscription || subscription.status !== "Ativa") return false;
      const adjustment = adjustments.find((item) => item.subscriptionId === member.subscriptionId && item.frequency === member.frequency && item.scheduledDate === member.originalDate);
      if (adjustment?.skipped || (adjustment?.addressId ?? subscription.addressId) !== group.addressId || adjustment?.addressId !== member.routing?.addressId || adjustment?.date !== member.routing?.date || adjustment?.period !== member.routing?.period) return false;
      const cycle = subscriptionCycles(subscription.items, subscription.date, subscription.period, subscription.cycleDeliveries).find((item) => item.frequency === member.frequency);
      if (!cycle || !validSubscriptionDelivery(cycle.date, cycle.date) || !validSubscriptionDelivery(member.originalDate, cycle.date) || cycle.period !== member.originalPeriod) return false;
      const offset = dayDifference(cycle.date, member.originalDate);
      const shift = dayDifference(member.routing?.date ?? member.originalDate, group.date);
      const items = (adjustment?.items ?? cycle.items).filter((item) => Number.isInteger(item.quantity) && item.quantity > 0);
      return offset % FREQUENCY_DAYS[cycle.frequency] === 0 && shift >= 0 && shift <= CONSOLIDATION_WINDOW_DAYS && group.date < addDays(member.originalDate, FREQUENCY_DAYS[cycle.frequency]) && items.length > 0 &&
        !(group.date >= today && items.every((item) => item.skipOnce));
    });
    // A remaining participant keeps the accepted date even if another leaves.
    // Its freight is recalculated from the remaining products, without a discount.
    return members.length ? [{ ...group, members }] : [];
  });
}

// A consolidation overrides only the selected occurrence, preserving every cadence.
export function planRecurringDeliveries(subscriptions: Subscription[], today: string, from = today, until = addDays(today, 100), consolidations: DeliveryConsolidation[] = [], adjustments: DeliveryAdjustment[] = []) {
  const groups = validConsolidations(subscriptions, consolidations, today, adjustments);
  const overrides = new Map(groups.flatMap((group) => group.members.map((member) => [memberKey(member.subscriptionId, member.frequency, member.originalDate), group] as const)));
  const changes = new Map(adjustments.map((adjustment) => [memberKey(adjustment.subscriptionId, adjustment.frequency, adjustment.scheduledDate), adjustment]));
  const deliveries: RecurringDelivery[] = [];
  const start = addDays(from < today ? from : today, -CONSOLIDATION_WINDOW_DAYS);
  for (const subscription of subscriptions) {
    if (subscription.status !== "Ativa") continue;
    for (const cycle of subscriptionCycles(subscription.items, subscription.date, subscription.period, subscription.cycleDeliveries)) {
      if (!validSubscriptionDelivery(cycle.date, cycle.date)) continue;
      const items = cycle.items.filter((item) => Number.isInteger(item.quantity) && item.quantity > 0);
      if (!items.length) continue;
      const days = FREQUENCY_DAYS[cycle.frequency];
      const offset = Math.max(0, Math.ceil(dayDifference(cycle.date, start) / days));
      const occurrences: RecurringDelivery[] = [];
      const scheduledDates = new Set<string>();
      for (let scheduledDate = addDays(cycle.date, offset * days); scheduledDate < until; scheduledDate = addDays(scheduledDate, days)) {
        scheduledDates.add(scheduledDate);
      }
      // A moved occurrence must remain visible after its original date passes.
      for (const adjustment of adjustments) {
        if (adjustment.subscriptionId === subscription.id && adjustment.frequency === cycle.frequency && validSubscriptionDelivery(adjustment.scheduledDate, cycle.date) && dayDifference(cycle.date, adjustment.scheduledDate) % days === 0) scheduledDates.add(adjustment.scheduledDate);
      }
      for (const scheduledDate of scheduledDates) {
        const group = overrides.get(memberKey(subscription.id, cycle.frequency, scheduledDate));
        const adjustment = changes.get(memberKey(subscription.id, cycle.frequency, scheduledDate));
        const paymentId = adjustment?.paymentId ?? subscription.paymentId;
        occurrences.push({
          subscriptionId: subscription.id, name: subscription.name, frequency: cycle.frequency,
          addressId: adjustment?.addressId ?? subscription.addressId, paymentId, scheduledDate, originalPeriod: cycle.period,
          date: group?.date ?? adjustment?.date ?? scheduledDate, period: group?.period ?? adjustment?.period ?? cycle.period,
          items, consolidationId: group?.id, productsCents: 0, freightCents: 0, totalCents: 0,
          paymentPending: subscription.paymentStatus === "Recusado" && paymentId === subscription.paymentId,
        });
      }
      occurrences.sort((a, b) => a.date.localeCompare(b.date));
      const next = occurrences.find((occurrence) => occurrence.date >= today);
      for (const occurrence of occurrences) {
        const adjustment = changes.get(memberKey(subscription.id, cycle.frequency, occurrence.scheduledDate));
        if (adjustment?.skipped) continue;
        occurrence.items = adjustment?.items ? adjustment.items.filter((item) => Number.isInteger(item.quantity) && item.quantity > 0).map((item) => ({ ...item, frequency: cycle.frequency, skipOnce: false })) : occurrence === next ? items.filter((item) => !item.skipOnce) : items.map((item) => ({ ...item, skipOnce: false }));
        if (!occurrence.items.length) continue;
        occurrence.productsCents = Math.round(total(occurrence.items) * 100);
        occurrence.freightCents = recurringFreightCents(occurrence.productsCents);
        deliveries.push(occurrence);
      }
    }
  }
  const combined = new Map<string, RecurringDelivery[]>();
  for (const delivery of deliveries) {
    if (!delivery.consolidationId) continue;
    const key = `${delivery.consolidationId}:${delivery.date}`;
    combined.set(key, [...(combined.get(key) ?? []), delivery]);
  }
  for (const members of combined.values()) {
    members.sort((a, b) => a.subscriptionId.localeCompare(b.subscriptionId) || a.frequency.localeCompare(b.frequency));
    const productsCents = members.reduce((sum, member) => sum + member.productsCents, 0);
    const freight = recurringFreightCents(productsCents);
    let remaining = freight;
    members.forEach((member, index) => {
      member.sharedFreight = members.length > 1;
      member.freightCents = index === members.length - 1 ? remaining : productsCents ? Math.floor(freight * member.productsCents / productsCents) : 0;
      remaining -= member.freightCents;
    });
  }
  for (const delivery of deliveries) delivery.totalCents = delivery.productsCents + delivery.freightCents;
  return deliveries.filter((delivery) => delivery.date >= from && delivery.date < until).sort((a, b) => a.date.localeCompare(b.date) || a.subscriptionId.localeCompare(b.subscriptionId) || a.frequency.localeCompare(b.frequency));
}

export function consolidationOffers(subscriptions: Subscription[], today: string, consolidations: DeliveryConsolidation[] = [], adjustments: DeliveryAdjustment[] = []) {
  const next = new Map<string, RecurringDelivery>();
  for (const delivery of planRecurringDeliveries(subscriptions, today, today, addDays(today, 100), consolidations, adjustments)) {
    const key = `${delivery.subscriptionId}:${delivery.frequency}`;
    if (!next.has(key)) next.set(key, delivery);
  }
  const byAddress = new Map<string, RecurringDelivery[]>();
  for (const delivery of next.values()) {
    if (delivery.consolidationId) continue;
    byAddress.set(delivery.addressId, [...(byAddress.get(delivery.addressId) ?? []), delivery]);
  }
  const offers = [];
  for (const [addressId, deliveries] of byAddress) {
    deliveries.sort((a, b) => a.date.localeCompare(b.date) || a.subscriptionId.localeCompare(b.subscriptionId));
    for (let index = 0; index < deliveries.length;) {
      const first = deliveries[index];
      const members = deliveries.slice(index).filter((delivery) => dayDifference(first.date, delivery.date) <= CONSOLIDATION_WINDOW_DAYS);
      index += members.length;
      if (members.length < 2) continue;
      const last = members[members.length - 1];
      if (members.some((member) => last.date >= addDays(member.scheduledDate, FREQUENCY_DAYS[member.frequency]))) continue;
      const productsCents = members.reduce((sum, member) => sum + member.productsCents, 0);
      offers.push({
        id: [addressId, last.date, last.period, ...members.map((member) => memberKey(member.subscriptionId, member.frequency, member.scheduledDate)).sort()].join("|"),
        addressId, date: last.date, period: last.period, members, productsCents,
        previousFreightCents: members.reduce((sum, member) => sum + member.freightCents, 0),
        freightCents: recurringFreightCents(productsCents),
        missingForFreeCents: Math.max(0, FREE_FREIGHT_MINIMUM_CENTS - productsCents),
      });
    }
  }
  return offers;
}

export function deliveryDates(deliveries: RecurringDelivery[], subscriptionId: string) {
  const dates: Partial<Record<Frequency, string[]>> = {};
  for (const delivery of deliveries.filter((item) => item.subscriptionId === subscriptionId)) {
    const list = dates[delivery.frequency] ?? [];
    if (list.length < 3) list.push(delivery.date);
    dates[delivery.frequency] = list;
  }
  return dates;
}
