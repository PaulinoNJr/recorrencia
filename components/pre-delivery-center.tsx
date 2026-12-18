"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, CreditCard, MapPin, Package, Plus, Pencil, SkipForward, Trash2 } from "lucide-react";
import { useStore } from "./store";
import { useToday } from "./use-today";
import { Breadcrumb } from "./shell";
import { Button, Modal, PageHeading, Quantity } from "./ui";
import { AddressChoices, DeliveryOptions, PaymentChoices } from "./choices";
import { ItemList } from "./products";
import { PreDeliveryRecommendations } from "./pre-delivery-recommendations";
import { products, productById } from "@/data/products";
import { changeDelivery, deliveryReviewHref, lastAdjustmentDate, reviewDelivery, sameDelivery } from "@/lib/pre-delivery";
import { planRecurringDeliveries } from "@/lib/recurring-deliveries";
import { FREE_FREIGHT_MINIMUM_CENTS } from "@/lib/recurring-freight";
import { saoPauloToday, validSubscriptionDelivery } from "@/lib/delivery-date";
import { dateLabel, money } from "@/lib/utils";
import type { DeliveryAdjustment, Frequency, SubscriptionItem } from "@/types";

type Action = "products" | "delivery" | "payment" | "remove" | "skip" | null;
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
const cents = (value: number) => money(value / 100);

function ProductRow({ item, editing, onEdit, onRemove, onQuantity }: {
  item: SubscriptionItem; editing?: boolean; onEdit?: () => void; onRemove: () => void; onQuantity?: (quantity: number) => void;
}) {
  const product = productById(item.substituteId || item.productId);
  return (
    <article className="pre-delivery-product" aria-label={product.name}>
      <img src={product.image} alt="" width="64" height="72" />
      <div className="pre-delivery-product-info"><h3>{product.name}</h3><p>Preço atual: <strong>{money(product.price)} / un.</strong></p>{product.stock === 0 && <p className="warning-text">Indisponível nesta entrega. Você pode remover ou escolher outro produto.</p>}</div>
      {editing ? <Quantity value={item.quantity} max={Math.max(item.quantity, Math.min(99, product.stock || item.quantity))} onChange={(quantity) => onQuantity?.(quantity)} /> : <span>{item.quantity} {item.quantity === 1 ? "unidade" : "unidades"}</span>}
      <strong>{money(product.price * item.quantity)}</strong>
      <div className="pre-delivery-product-actions">{!editing && <button type="button" className="text-action" aria-label={`Editar quantidade de ${product.name}`} onClick={onEdit}><Pencil size={15} /> Editar</button>}<button type="button" className="text-action" aria-label={`Remover ${product.name} desta entrega`} onClick={onRemove}><Trash2 size={15} /> Remover</button></div>
    </article>
  );
}

export function PreDeliveryCenter({ id, frequency, scheduledDate }: { id: string; frequency?: Frequency; scheduledDate?: string }) {
  const { state, ready, setState, notify } = useStore();
  const today = useToday();
  const router = useRouter();
  const [action, setAction] = useState<Action>(null);
  const [pendingItems, setPendingItems] = useState<SubscriptionItem[]>([]);
  const [search, setSearch] = useState("");
  const [removingId, setRemovingId] = useState("");
  const [deliveryForm, setDeliveryForm] = useState({ addressId: "", date: "", period: "" });
  const [paymentId, setPaymentId] = useState("");
  const subscription = state.subscriptions.find((item) => item.id === id);
  const delivery = reviewDelivery(state, id, today, frequency, scheduledDate);
  const canonical = ready && delivery && (!frequency || !scheduledDate) ? deliveryReviewHref(delivery) : undefined;
  useEffect(() => { if (canonical) router.replace(canonical); }, [canonical, router]);
  if (!ready || canonical) return <main className="container loading">Carregando a próxima entrega…</main>;
  if (!subscription || !delivery) {
    const current = planRecurringDeliveries(state.subscriptions, today, undefined, undefined, state.deliveryConsolidations, state.deliveryAdjustments).find((item) => item.subscriptionId === id);
    return (
      <main className="container pre-delivery-center"><PageHeading title="Central pré-entrega" /><section className="panel section-panel"><h2>{!subscription ? "Recorrência não encontrada" : subscription.status !== "Ativa" ? `Recorrência ${subscription.status.toLocaleLowerCase("pt-BR")}` : "Este aviso não está mais disponível"}</h2><p>Confira a programação atual antes de fazer alterações.</p>{current ? <Link className="btn primary" href={deliveryReviewHref(current)}>Revisar próxima entrega</Link> : <Link className="btn secondary" href="/minhas-assinaturas">Ver minhas recorrências</Link>}</section></main>
    );
  }
  const identity = { subscriptionId: id, frequency: delivery.frequency, scheduledDate: delivery.scheduledDate };
  const adjustment = state.deliveryAdjustments?.find((item) => sameDelivery(item, identity));
  const apply = (patch: Partial<Omit<DeliveryAdjustment, "subscriptionId" | "frequency" | "scheduledDate">>, message: string) => {
    let applied = false;
    setState((current) => {
      const next = changeDelivery(current, identity, patch, saoPauloToday());
      applied = next !== current;
      return next;
    });
    if (applied) { setAction(null); notify(message); }
    else notify("Esta entrega mudou ou o ajuste não é válido. Confira a programação atual.");
  };
  if (adjustment?.skipped) {
    const next = planRecurringDeliveries(state.subscriptions, today, undefined, undefined, state.deliveryConsolidations, state.deliveryAdjustments).find((item) => item.subscriptionId === id && item.frequency === delivery.frequency);
    return (
      <main className="container pre-delivery-center"><Breadcrumb items={[{ label: "Minhas compras recorrentes", href: "/minhas-assinaturas" }, { label: "Central pré-entrega" }]} /><PageHeading title="Entrega pulada" description={subscription.name} /><section className="panel section-panel" aria-label="Confirmação de entrega pulada"><h2>A entrega de {dateLabel(delivery.date)} foi pulada</h2><p>Produtos e frete desta ocorrência: <strong>{money(0)}</strong>. Os próximos ciclos continuam programados.</p>{next && <p>Próxima entrega: <strong>{dateLabel(next.date)} · {next.period}</strong></p>}<div className="pre-delivery-actions"><Button variant="secondary" onClick={() => apply({ skipped: false }, "Pulo desfeito. Entrega e valores recalculados.")}>Desfazer pulo</Button><Link className="text-action" href="/minhas-assinaturas">Voltar às recorrências</Link></div></section></main>
    );
  }
  const address = state.addresses.find((item) => item.id === delivery.addressId);
  const payment = state.payments.find((item) => item.id === delivery.paymentId);
  const planned = planRecurringDeliveries(state.subscriptions, today, undefined, undefined, state.deliveryConsolidations, state.deliveryAdjustments);
  const together = delivery.consolidationId ? planned.filter((item) => item.consolidationId === delivery.consolidationId && !sameDelivery(item, identity)) : [];
  const combinedProducts = delivery.productsCents + together.reduce((sum, item) => sum + item.productsCents, 0);
  const missing = Math.max(0, FREE_FREIGHT_MINIMUM_CENTS - combinedProducts);
  const maxDate = lastAdjustmentDate(identity);
  const invalidDate = !validSubscriptionDelivery(deliveryForm.date, today) || deliveryForm.date > maxDate;
  const validItems = pendingItems.length > 0 && pendingItems.every((item) => Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 99);
  const productChanges = JSON.stringify(pendingItems) !== JSON.stringify(delivery.items);
  const routeChanges = deliveryForm.addressId !== delivery.addressId || deliveryForm.date !== delivery.date || deliveryForm.period !== delivery.period;
  const available = products.filter((product) => product.id !== "substituto" && product.eligible && product.stock > 0 && !pendingItems.some((item) => item.productId === product.id) && normalize(`${product.name} ${product.category}`).includes(normalize(search.trim())));
  const previewState = action === "products" && validItems ? changeDelivery(state, identity, { items: pendingItems }, today) : action === "delivery" && !invalidDate ? changeDelivery(state, identity, deliveryForm, today) : state;
  const preview = reviewDelivery(previewState, id, today, delivery.frequency, delivery.scheduledDate) ?? delivery;
  const openProducts = () => { setPendingItems(delivery.items.map((item) => ({ ...item }))); setSearch(""); setAction("products"); };
  const openDelivery = () => { setDeliveryForm({ addressId: delivery.addressId, date: delivery.date, period: delivery.period }); setAction("delivery"); };
  const quote = (value: typeof delivery) => <dl className="pre-delivery-quote"><div><dt>Produtos a preço atual</dt><dd>{cents(value.productsCents)}</dd></div><div><dt>{value.sharedFreight ? "Sua parcela do frete" : "Frete desta entrega"}</dt><dd>{value.freightCents ? cents(value.freightCents) : "Grátis"}</dd></div><div className="pre-delivery-total"><dt>Total estimado</dt><dd>{cents(value.totalCents)}</dd></div></dl>;
  return (
    <main className="container pre-delivery-center">
      <Breadcrumb items={[{ label: "Minhas compras recorrentes", href: "/minhas-assinaturas" }, { label: subscription.name, href: `/minhas-assinaturas/${id}` }, { label: "Central pré-entrega" }]} />
      <PageHeading title="Central pré-entrega" description={`${subscription.name} · ${delivery.frequency}`} eyebrow="CONFIRA ANTES DE RECEBER" />
      <div className="notice"><Package size={21} /><span><strong>Os ajustes desta central valem somente nesta entrega.</strong> Para incluir uma sugestão também nos próximos ciclos, escolha explicitamente “Adicionar à recorrência”. Sua compra de hoje está preservada.</span></div>
      <div className="pre-delivery-grid">
        <div className="pre-delivery-sections">
          <section className="panel section-panel" aria-labelledby="pre-delivery-products-title">
            <div className="section-title"><h2 id="pre-delivery-products-title">Produtos desta entrega</h2><button className="text-action" type="button" onClick={openProducts}>Editar produtos</button></div>
            <p className="muted">Preços atuais do catálogo em {dateLabel(today)}. Confira o valor por unidade e o subtotal de cada produto.</p>
            <div className="pre-delivery-products">{delivery.items.map((item) => <ProductRow item={item} key={item.productId} onEdit={openProducts} onRemove={() => { setRemovingId(item.productId); setAction("remove"); }} />)}</div>
            <button className="btn secondary" type="button" onClick={openProducts}><Plus size={17} /> Adicionar produtos</button>
          </section>
          <PreDeliveryRecommendations subscription={subscription} delivery={delivery} today={today} />
          <section className="panel section-panel" aria-labelledby="pre-delivery-address-title">
            <div className="section-title"><h2 id="pre-delivery-address-title"><MapPin size={20} /> Data e endereço</h2><button className="text-action" type="button" onClick={openDelivery}>Editar entrega</button></div>
            <p className="pre-delivery-date"><CalendarDays size={19} /><strong>{dateLabel(delivery.date)} · {delivery.period}</strong></p>
            <p><strong>{address?.label}</strong><br />{address?.street}<br />{address?.city} · {address?.zip}</p>
          </section>
          <section className="panel section-panel" aria-labelledby="pre-delivery-payment-title">
            <div className="section-title"><h2 id="pre-delivery-payment-title"><CreditCard size={20} /> Cartão desta entrega</h2><button className="text-action" type="button" onClick={() => { setPaymentId(delivery.paymentId); setAction("payment"); }}>Editar cartão</button></div>
            <p><strong>{payment?.brand} · final {payment?.last4}</strong><br />{payment?.holder}<br />Validade {payment?.expiry}</p>
            {delivery.paymentPending && <p className="warning-text">Pagamento a regularizar. Escolha outro cartão para esta entrega.</p>}
          </section>
          {together.length > 0 && <section className="panel section-panel" aria-labelledby="pre-delivery-together-title"><h2 id="pre-delivery-together-title">Também nesta entrega reunida</h2><p>Os produtos abaixo pertencem a outras recorrências. Cada uma mantém seus próprios ajustes e cartão.</p>{together.map((other) => {
            const card = state.payments.find((item) => item.id === other.paymentId);
            return <article className="pre-delivery-related" key={`${other.subscriptionId}:${other.frequency}`}><h3>{other.name} · {other.frequency}</h3><ItemList items={other.items} recurring={false} /><p>{card?.brand} · final {card?.last4}</p><Link className="text-action" href={deliveryReviewHref(other)}>Revisar {other.name}</Link></article>;
          })}</section>}
          <section className="panel section-panel"><h2>Precisa deixar para depois?</h2><p>Pule somente esta entrega. A recorrência continua nas datas seguintes.</p><div className="pre-delivery-actions"><button className="btn secondary" type="button" onClick={() => setAction("skip")}><SkipForward size={18} /> Pular entrega</button><Link className="text-action" href={`/minhas-assinaturas/${id}`}>Gerenciar recorrência</Link></div></section>
        </div>
        <aside className="panel section-panel pre-delivery-summary" aria-label="Resumo desta entrega"><h2>Resumo desta entrega</h2><p>{dateLabel(delivery.date)} · {delivery.period}</p>{quote(delivery)}{delivery.sharedFreight && <p className="muted">Frete compartilhado com {together.length} {together.length === 1 ? "outra recorrência" : "outras recorrências"}. Frete total da entrega reunida: {cents(delivery.freightCents + together.reduce((sum, item) => sum + item.freightCents, 0))}.</p>}<p className="pre-delivery-free">{missing ? `Faltam ${cents(missing)} em produtos para o mínimo de ${cents(FREE_FREIGHT_MINIMUM_CENTS)} de frete grátis.` : "Mínimo de frete grátis atingido nesta entrega."}</p><p className="muted">Valores estimados com os preços atuais do catálogo. Preços, frete e disponibilidade podem variar até a confirmação do ciclo.</p><Link className="text-action" href="/minhas-assinaturas/financeiro">Ver Financeiro</Link></aside>
      </div>
      {action === "products" && <Modal title="Editar produtos desta entrega" onClose={() => setAction(null)}>
        <p>Adicionar, remover ou ajustar quantidades aqui vale somente para esta entrega.</p>
        <div className="pre-delivery-products">{pendingItems.map((item) => <ProductRow item={item} key={item.productId} editing onQuantity={(quantity) => setPendingItems((current) => current.map((row) => row.productId === item.productId ? { ...row, quantity } : row))} onRemove={() => setPendingItems((current) => current.filter((row) => row.productId !== item.productId))} />)}</div>
        {!pendingItems.length && <p role="status">Adicione um produto para salvar ou use Pular entrega na central para não receber esta ocorrência.</p>}
        <label className="pre-delivery-search">Buscar produtos para esta entrega<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Ex.: leite, pão ou feijão" /></label>
        <div className="pre-delivery-catalog" aria-label="Produtos disponíveis para esta entrega">{available.map((product) => <article key={product.id}><img src={product.image} alt="" width="48" height="56" /><div><h3>{product.name}</h3><p>{money(product.price)} / un.</p></div><button type="button" className="text-action" aria-label={`Adicionar ${product.name} a esta entrega`} onClick={() => setPendingItems((current) => [...current, { productId: product.id, quantity: 1, frequency: delivery.frequency }])}><Plus size={15} /> Somente nesta entrega</button></article>)}{!available.length && <p>Nenhum outro produto disponível para esta busca.</p>}</div>
        {validItems && quote(preview)}
        <div className="modal-actions"><Button variant="secondary" onClick={() => setAction(null)}>Cancelar</Button><Button disabled={!validItems || !productChanges} onClick={() => apply({ items: pendingItems }, "Produtos desta entrega atualizados. Frete e total recalculados.")}>Salvar produtos desta entrega</Button></div>
      </Modal>}
      {action === "delivery" && <Modal title="Editar entrega" onClose={() => setAction(null)}>
        <p>Endereço, data e período serão alterados somente nesta ocorrência.</p><AddressChoices value={deliveryForm.addressId} onChange={(addressId) => setDeliveryForm((current) => ({ ...current, addressId }))} /><DeliveryOptions date={deliveryForm.date} period={deliveryForm.period} minDate={today} maxDate={maxDate} onChange={(change) => setDeliveryForm((current) => ({ ...current, ...change }))} /><p className="muted">Escolha até {dateLabel(maxDate)}, antes do próximo ciclo. Os ciclos seguintes mantêm suas datas.</p>{delivery.consolidationId && <p className="notice">Mudar data, período ou endereço pode separar esta ocorrência da entrega reunida. O frete será recalculado.</p>}{!invalidDate && quote(preview)}<div className="modal-actions"><Button variant="secondary" onClick={() => setAction(null)}>Cancelar</Button><Button disabled={invalidDate || !deliveryForm.addressId || !routeChanges} onClick={() => apply(deliveryForm, "Data e endereço desta entrega atualizados.")}>Salvar entrega</Button></div>
      </Modal>}
      {action === "payment" && <Modal title="Cartão desta entrega" onClose={() => setAction(null)}><p>Escolha o cartão somente para esta entrega. O cartão padrão da recorrência continua o mesmo.</p><PaymentChoices value={paymentId} onChange={setPaymentId} /><div className="modal-actions"><Button variant="secondary" onClick={() => setAction(null)}>Cancelar</Button><Button disabled={!paymentId || paymentId === delivery.paymentId} onClick={() => apply({ paymentId }, "Cartão desta entrega atualizado.")}>Salvar cartão desta entrega</Button></div></Modal>}
      {action === "remove" && <Modal title="Remover produto desta entrega" onClose={() => setAction(null)}><p>{productById(delivery.items.find((item) => item.productId === removingId)?.substituteId || removingId).name} será removido somente desta ocorrência. Ele continua nos próximos ciclos.</p>{delivery.items.length === 1 && <p>Este é o último produto. Para não gerar uma entrega vazia, esta ocorrência será pulada.</p>}<div className="modal-actions"><Button variant="secondary" onClick={() => setAction(null)}>Cancelar</Button><Button onClick={() => delivery.items.length === 1 ? apply({ skipped: true }, "Entrega pulada. Produtos e frete desta ocorrência foram removidos da previsão.") : apply({ items: delivery.items.filter((item) => item.productId !== removingId) }, "Produto removido desta entrega. Frete e total recalculados.")}>{delivery.items.length === 1 ? "Pular somente esta entrega" : "Remover produto desta entrega"}</Button></div></Modal>}
      {action === "skip" && <Modal title="Pular esta entrega?" onClose={() => setAction(null)}><p>A entrega de <strong>{dateLabel(delivery.date)}</strong> será pulada. Produtos e frete desta ocorrência sairão da previsão. A recorrência continuará nos ciclos seguintes.</p>{delivery.sharedFreight && <p>As outras recorrências da entrega reunida continuam programadas, com frete recalculado.</p>}<div className="modal-actions"><Button variant="secondary" onClick={() => setAction(null)}>Manter entrega</Button><Button onClick={() => apply({ skipped: true }, "Entrega pulada. Produtos e frete desta ocorrência foram removidos da previsão.")}>Pular somente esta entrega</Button></div></Modal>}
    </main>
  );
}
