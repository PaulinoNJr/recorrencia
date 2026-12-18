import type { DeliveryAdjustment, DeliveryConsolidation, Frequency, Subscription } from "@/types";
import { planRecurringDeliveries, RECURRING_FREIGHT_CENTS } from "./recurring-deliveries";

export const ESTIMATED_FREIGHT_CENTS = RECURRING_FREIGHT_CENTS;

export interface EstimatedCharge {
  subscriptionId: string;
  name: string;
  frequency: Frequency;
  date: string;
  productsCents: number;
  freightCents: number;
  totalCents: number;
  paymentPending: boolean;
  consolidationId?: string;
  sharedFreight?: boolean;
}

function calendarMonth(today: string, offset: number) {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1 + offset;
  const date = new Date(Date.UTC(year, month, 1, 12));
  const start = date.toISOString().slice(0, 10);
  const end = new Date(Date.UTC(year, month + 1, 1, 12)).toISOString().slice(0, 10);
  const name = new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" }).format(date);
  const label = name.charAt(0).toUpperCase() + name.slice(1);
  return { key: start.slice(0, 7), start, end, label, year: date.getUTCFullYear() };
}

function monthCosts(charges: EstimatedCharge[], month: ReturnType<typeof calendarMonth>) {
  const deliveries = charges.filter((charge) => charge.date >= month.start && charge.date < month.end);
  const productsCents = deliveries.reduce((sum, charge) => sum + charge.productsCents, 0);
  const freightCents = deliveries.reduce((sum, charge) => sum + charge.freightCents, 0);
  const count = new Set(deliveries.map((charge) => charge.consolidationId ? `${charge.consolidationId}:${charge.date}` : `${charge.subscriptionId}:${charge.frequency}:${charge.date}`)).size;
  return { ...month, count, firstDate: deliveries.map((charge) => charge.date).sort()[0], productsCents, freightCents, totalCents: productsCents + freightCents };
}

export function projectRecurringCosts(subscriptions: Subscription[], today: string, consolidations: DeliveryConsolidation[] = [], adjustments: DeliveryAdjustment[] = []) {
  const calendar = [0, 1, 2].map((offset) => calendarMonth(today, offset));
  const monthStart = calendar[0].start;
  const monthEnd = calendar[0].end;
  const horizonEnd = calendar[2].end;
  const charges: EstimatedCharge[] = planRecurringDeliveries(subscriptions, today, monthStart, horizonEnd, consolidations, adjustments);
  const upcoming = planRecurringDeliveries(subscriptions, today, today, undefined, consolidations, adjustments);
  const rows = subscriptions.map((subscription) => {
    const subscriptionCharges = charges.filter((charge) => charge.subscriptionId === subscription.id);
    const months = calendar.map((month) => monthCosts(subscriptionCharges, month));
    return {
      subscription,
      nextDate: upcoming.find((delivery) => delivery.subscriptionId === subscription.id)?.date,
      months,
      count: months[0].count,
      productsCents: months[0].productsCents,
      freightCents: months[0].freightCents,
      totalCents: months[0].totalCents,
    };
  });
  charges.sort((a, b) => a.date.localeCompare(b.date) || a.subscriptionId.localeCompare(b.subscriptionId) || a.frequency.localeCompare(b.frequency));
  const months = calendar.map((month) => monthCosts(charges, month));
  const upcomingCharges = charges.filter((charge) => charge.date >= today);
  const upcomingMonths = calendar.map((month) => monthCosts(upcomingCharges, month));
  return {
    today,
    monthStart,
    monthEnd,
    horizonEnd,
    months,
    upcomingMonths,
    rows,
    charges,
    upcomingCharges,
    monthlyCount: months[0].count,
    productsCents: months[0].productsCents,
    freightCents: months[0].freightCents,
    totalCents: months[0].totalCents,
  };
}
