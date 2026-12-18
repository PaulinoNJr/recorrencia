"use client";
import { useState } from "react";
import { ShoppingBag } from "lucide-react";
import { products } from "@/data/products";
import { addDeliveryRecommendation, reviewDelivery, type DeliveryIdentity, type RecommendationScope } from "@/lib/pre-delivery";
import { recommendationScore } from "@/lib/product-recommendations";
import { saoPauloToday } from "@/lib/delivery-date";
import { dateLabel, money } from "@/lib/utils";
import type { RecurringDelivery } from "@/lib/recurring-deliveries";
import type { Subscription } from "@/types";
import { useStore } from "./store";
import { Button, Modal } from "./ui";

export function PreDeliveryRecommendations({ subscription, delivery, today }: { subscription: Subscription; delivery: RecurringDelivery; today: string }) {
  const { state, setState, notify } = useStore();
  const [choice, setChoice] = useState<{ productId: string; scope: RecommendationScope } | null>(null);
  const identity: DeliveryIdentity = { subscriptionId: subscription.id, frequency: delivery.frequency, scheduledDate: delivery.scheduledDate };
  const inDelivery = (id: string) => delivery.items.some((item) => item.productId === id);
  const inSubscription = (id: string) => subscription.items.some((item) => item.productId === id && item.frequency === delivery.frequency);
  const suggestions = products.filter((product) => product.id !== "substituto" && product.eligible && product.stock > 0 && !(inDelivery(product.id) && inSubscription(product.id)))
    .sort((a, b) => Number(inDelivery(b.id) && !inSubscription(b.id)) - Number(inDelivery(a.id) && !inSubscription(a.id)) || recommendationScore(b, delivery.items) - recommendationScore(a, delivery.items)).slice(0, 3);
  const product = choice && products.find((item) => item.id === choice.productId);
  const previewState = choice ? addDeliveryRecommendation(state, identity, choice.productId, choice.scope, today) : state;
  const preview = reviewDelivery(previewState, subscription.id, today, delivery.frequency, delivery.scheduledDate) ?? delivery;
  const quantity = product ? delivery.items.find((item) => item.productId === product.id)?.quantity ?? 1 : 1;
  if (!suggestions.length && !choice) return null;
  return <section className="panel section-panel pre-delivery-recommendations" aria-labelledby="pre-delivery-recommendations-title">
    <h2 id="pre-delivery-recommendations-title"><ShoppingBag size={21} /> Sugestões para sua entrega</h2>
    <p>Escolha o que combina com você e onde adicionar. Nenhuma sugestão é incluída automaticamente.</p>
    <div className="pre-delivery-recommendation-grid">{suggestions.map((suggestion) => <article className="pre-delivery-recommendation" key={suggestion.id} aria-label={`Sugestão: ${suggestion.name}`}>
      <img src={suggestion.image} alt="" width="64" height="72" /><h3>{suggestion.name}</h3><p>{money(suggestion.price)} / un.</p>
      <div className="pre-delivery-recommendation-options">
        <div><Button variant="secondary" disabled={inDelivery(suggestion.id)} onClick={() => setChoice({ productId: suggestion.id, scope: "delivery" })}>Somente nesta entrega</Button><p>{inDelivery(suggestion.id) ? "Já está nesta entrega." : `Adicionar 1 unidade em ${dateLabel(delivery.date)}. Próximos ciclos preservados.`}</p></div>
        <div><Button variant="secondary" disabled={inSubscription(suggestion.id)} onClick={() => setChoice({ productId: suggestion.id, scope: "subscription" })}>Adicionar à recorrência</Button><p>{inSubscription(suggestion.id) ? "Já faz parte da recorrência." : `Nesta entrega e nos próximos ciclos de “${subscription.name}” (${delivery.frequency}).`}</p></div>
      </div>
    </article>)}</div>
    {choice && product && <Modal title={choice.scope === "delivery" ? "Adicionar somente nesta entrega" : "Adicionar à recorrência"} onClose={() => setChoice(null)}>
      <p><strong>{product.name} · {quantity} {quantity === 1 ? "unidade" : "unidades"}</strong> · {money(product.price * quantity)} a preço atual.</p>
      <p className="notice">{choice.scope === "delivery" ? `Somente na entrega de ${dateLabel(delivery.date)}. O produto não será adicionado aos próximos ciclos.` : `O produto fará parte de “${subscription.name}” (${delivery.frequency}), nesta entrega e nos próximos ciclos. Você poderá editar ou remover depois.`}</p>
      {choice.scope === "subscription" && inDelivery(product.id) && <p>O produto já está nesta entrega. A quantidade atual será mantida, sem duplicar.</p>}
      <dl className="pre-delivery-quote"><div><dt>Total desta entrega antes</dt><dd>{money(delivery.totalCents / 100)}</dd></div><div><dt>Produtos após adicionar</dt><dd>{money(preview.productsCents / 100)}</dd></div><div><dt>{preview.sharedFreight ? "Sua parcela do frete" : "Frete desta entrega"}</dt><dd>{preview.freightCents ? money(preview.freightCents / 100) : "Grátis"}</dd></div><div className="pre-delivery-total"><dt>Total estimado após adicionar</dt><dd>{money(preview.totalCents / 100)}</dd></div></dl>
      {choice.scope === "subscription" && <p>Nos próximos ciclos: {quantity} {quantity === 1 ? "unidade" : "unidades"} por entrega, {money(product.price * quantity)} estimados em produtos. O frete será recalculado por ciclo.</p>}
      <p className="muted">Preços, frete e disponibilidade podem variar. Sua compra de hoje permanece preservada.</p>
      <div className="modal-actions"><Button variant="secondary" onClick={() => setChoice(null)}>Cancelar</Button><Button disabled={previewState === state} onClick={() => {
        let applied = false;
        setState((current) => {
          const next = addDeliveryRecommendation(current, identity, choice.productId, choice.scope, saoPauloToday());
          applied = next !== current;
          return next;
        });
        if (applied) {
          notify(choice.scope === "delivery" ? `${product.name}: adicionado somente nesta entrega. Próximos ciclos preservados.` : `${product.name}: adicionado a “${subscription.name}” nesta entrega e nos próximos ciclos.`);
          setChoice(null);
        } else notify("Esta entrega ou o produto mudou. Confira os dados antes de adicionar.");
      }}>{choice.scope === "delivery" ? "Confirmar somente nesta entrega" : "Confirmar na recorrência"}</Button></div>
    </Modal>}
  </section>;
}
