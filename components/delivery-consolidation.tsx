"use client";
import { useState } from "react";
import { Truck } from "lucide-react";
import { useStore } from "./store";
import { consolidationOffers, FREE_FREIGHT_MINIMUM_CENTS, planRecurringDeliveries } from "@/lib/recurring-deliveries";
import { saoPauloToday } from "@/lib/delivery-date";
import { dateLabel, money } from "@/lib/utils";

export function DeliveryConsolidationOptions({ subscriptionIds }: { subscriptionIds?: string[] }) {
  const { state, setState, ready, notify } = useStore();
  const [dismissed, setDismissed] = useState<string[]>([]);
  const today = saoPauloToday();
  const offers = consolidationOffers(state.subscriptions, today, state.deliveryConsolidations, state.deliveryAdjustments).filter((offer) =>
    !dismissed.includes(offer.id) && (!subscriptionIds || offer.members.some((member) => subscriptionIds.includes(member.subscriptionId))),
  );
  const planned = planRecurringDeliveries(state.subscriptions, today, undefined, undefined, state.deliveryConsolidations, state.deliveryAdjustments);
  const grouped = (state.deliveryConsolidations ?? []).map((group) => ({
    ...group, deliveries: planned.filter((delivery) => delivery.consolidationId === group.id),
  })).filter((group) => group.deliveries.length > 0 && (!subscriptionIds || group.deliveries.some((delivery) => subscriptionIds.includes(delivery.subscriptionId))));
  if (!ready || (!offers.length && !grouped.length)) return null;
  const cents = (value: number) => money(value / 100);
  return (
    <section className="delivery-consolidation-options" aria-label="Reunir entregas recorrentes">
      {offers.map((offer) => {
        const address = state.addresses.find((item) => item.id === offer.addressId);
        const weekdays = [...new Set(offer.members.map((member) => new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" }).format(new Date(`${member.date}T12:00:00Z`))))];
        const days = new Intl.ListFormat("pt-BR").format(weekdays);
        return (
          <article className="panel delivery-consolidation-card" aria-label={`Sugestão de entregas juntas · ${address?.label ?? offer.addressId}`} key={offer.id}>
            <h2><Truck size={22} /> Receba suas recorrências juntas</h2>
            <p>Você tem {weekdays.length === 1 ? `${offer.members.length} entregas no mesmo dia` : `entregas ${days}`}. Deseja receber tudo junto?</p>
            <p><strong>{address?.label}</strong> · {address?.street} · {address?.city}</p>
            <ul>{offer.members.map((member) => <li key={`${member.subscriptionId}:${member.frequency}`}><strong>{member.name}</strong> · {member.frequency} · {dateLabel(member.date)} · {member.period}</li>)}</ul>
            <p>Receber tudo em <strong>{dateLabel(offer.date)} · {offer.period}</strong>.</p>
            <dl className="consolidation-quote">
              <div><dt>Produtos reunidos</dt><dd>{cents(offer.productsCents)}</dd></div>
              <div><dt>Fretes separados</dt><dd>{cents(offer.previousFreightCents)}</dd></div>
              <div><dt>Frete da entrega reunida</dt><dd>{offer.freightCents ? cents(offer.freightCents) : "Grátis"}</dd></div>
              <div><dt>Economia de frete</dt><dd>{cents(offer.previousFreightCents - offer.freightCents)}</dd></div>
              <div><dt>Total estimado reunido</dt><dd>{cents(offer.productsCents + offer.freightCents)}</dd></div>
            </dl>
            <p className="consolidation-free-freight">{offer.missingForFreeCents
              ? `Faltam ${cents(offer.missingForFreeCents)} em produtos para atingir o mínimo de ${cents(FREE_FREIGHT_MINIMUM_CENTS)} para frete grátis.`
              : `Frete grátis atingido: mínimo de ${cents(FREE_FREIGHT_MINIMUM_CENTS)} em produtos.`}</p>
            <p className="muted">A mudança vale apenas para essas entregas. As próximas datas e frequências continuam como estão. O frete compartilhado é dividido entre as recorrências. Valores estimados do protótipo, sujeitos a revisão.</p>
            <div className="consolidation-actions">
              <button className="btn primary" type="button" onClick={() => {
                setState((current) => {
                  const fresh = consolidationOffers(current.subscriptions, saoPauloToday(), current.deliveryConsolidations, current.deliveryAdjustments).find((item) => item.id === offer.id);
                  if (!fresh) return current;
                  return { ...current, deliveryConsolidations: [...(current.deliveryConsolidations ?? []), {
                    id: fresh.id, addressId: fresh.addressId, date: fresh.date, period: fresh.period,
                    members: fresh.members.map((member) => {
                      const adjustment = current.deliveryAdjustments?.find((item) => item.subscriptionId === member.subscriptionId && item.frequency === member.frequency && item.scheduledDate === member.scheduledDate);
                      return { subscriptionId: member.subscriptionId, frequency: member.frequency, originalDate: member.scheduledDate, originalPeriod: member.originalPeriod, routing: adjustment ? { date: adjustment.date, period: adjustment.period, addressId: adjustment.addressId } : undefined };
                    }),
                  }] };
                });
                notify("Entregas reunidas. Frete e próximas entregas recalculados.");
              }}>Receber tudo junto em {dateLabel(offer.date)}</button>
              <button className="text-action" type="button" onClick={() => setDismissed((current) => [...current, offer.id])}>Manter entregas separadas</button>
            </div>
          </article>
        );
      })}
      {grouped.map((group) => {
        const address = state.addresses.find((item) => item.id === group.addressId);
        const freight = group.deliveries.reduce((sum, delivery) => sum + delivery.freightCents, 0);
        const shared = group.deliveries.length > 1;
        const previousDate = (delivery: typeof group.deliveries[number]) => state.deliveryAdjustments?.find((item) => item.subscriptionId === delivery.subscriptionId && item.frequency === delivery.frequency && item.scheduledDate === delivery.scheduledDate)?.date ?? delivery.scheduledDate;
        const canUndo = group.deliveries.every((delivery) => previousDate(delivery) >= today);
        return (
          <article className="panel delivery-consolidation-card is-confirmed" aria-label={`${shared ? "Entregas reunidas" : "Entrega ajustada"} · ${address?.label ?? group.addressId}`} key={group.id}>
            <h2><Truck size={22} /> {shared ? "Entregas reunidas" : "Entrega ajustada"}</h2>
            <p><strong>{dateLabel(group.date)} · {group.period}</strong> · {address?.label} · {address?.street}</p>
            <ul>{group.deliveries.map((delivery) => <li key={`${delivery.subscriptionId}:${delivery.frequency}`}>{delivery.name} · {delivery.frequency}</li>)}</ul>
            <p>Frete {shared ? "único" : "recalculado"} desta entrega: <strong>{freight ? cents(freight) : "Grátis"}</strong>. Próximas frequências preservadas.</p>
            <p className="muted">Se uma recorrência for alterada, pausada ou cancelada, as demais mantêm a data aceita e o frete é recalculado com os produtos restantes.</p>
            {!canUndo && <p className="muted">Uma data original já passou. Para separar as entregas, escolha novas datas nos detalhes das recorrências.</p>}
            <button className="text-action" type="button" disabled={!canUndo} onClick={() => {
              if (group.deliveries.some((delivery) => previousDate(delivery) < saoPauloToday())) {
                notify("Uma data original já passou. Escolha novas datas nos detalhes para separar as entregas.");
                return;
              }
              setState((current) => ({ ...current, deliveryConsolidations: current.deliveryConsolidations?.filter((item) => item.id !== group.id) }));
              notify("Entregas separadas novamente. Datas e fretes recalculados.");
            }}>Desfazer agrupamento</button>
          </article>
        );
      })}
    </section>
  );
}
