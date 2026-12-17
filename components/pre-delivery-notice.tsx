"use client";
import Link from "next/link";
import { BellRing } from "lucide-react";
import { useStore } from "./store";
import { useToday } from "./use-today";
import { planRecurringDeliveries } from "@/lib/recurring-deliveries";
import { deliveryReviewHref, PRE_DELIVERY_NOTICE_DAYS } from "@/lib/pre-delivery";
import { addDays, dateLabel, money } from "@/lib/utils";

export function PreDeliveryNotice() {
  const { state, ready } = useStore();
  const today = useToday();
  if (!ready || !state.customer) return null;
  const next = planRecurringDeliveries(state.subscriptions, today, today, addDays(today, PRE_DELIVERY_NOTICE_DAYS + 1), state.deliveryConsolidations, state.deliveryAdjustments)[0];
  if (!next) return null;
  return (
    <aside className="container pre-delivery-notice" aria-label="Aviso de próxima entrega">
      <BellRing size={23} />
      <div><strong>Sua próxima entrega está chegando</strong><p>{next.name} · {dateLabel(next.date)} · {money(next.totalCents / 100)} estimados. Confira produtos, valores e dados de recebimento.</p></div>
      <Link className="btn secondary" href={deliveryReviewHref(next)}>Abrir central pré-entrega</Link>
    </aside>
  );
}
