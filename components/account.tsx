"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Repeat2,
  ArrowRight,
  CalendarDays,
  Package,
  Plus,
  ChevronRight,
  AlertTriangle,
  Pause,
  SkipForward,
  CreditCard,
  MapPin,
  History,
  Check,
  Truck,
  Settings2,
  Trash2,
  Pencil,
  XCircle,
} from "lucide-react";
import { useStore } from "./store";
import { SubscriptionAccountNav } from "./subscription-account-nav";
import { SubscriptionRename } from "./subscription-rename";
import { UpcomingDeliveries } from "./upcoming-deliveries";
import { DeliveryConsolidationOptions } from "./delivery-consolidation";
import { deliveryDates, planRecurringDeliveries, recurringFreightCents } from "@/lib/recurring-deliveries";
import { deliveryReviewHref } from "@/lib/pre-delivery";
import { Breadcrumb } from "./shell";
import { Badge, Button, EmptyState, Modal, PageHeading, Summary } from "./ui";
import { ItemList, ProductEditor } from "./products";
import { AddressChoices, DeliveryOptions, PaymentChoices } from "./choices";
import { dateLabel, money, total, addDays, nextCycle } from "@/lib/utils";
import { productById } from "@/data/products";
import { saoPauloToday, firstDeliveryWindow, validSubscriptionDelivery } from "@/lib/delivery-date";
import { CancellationReasonCode, Status, SubscriptionItem } from "@/types";
import { CANCELLATION_REASONS, cancellationReasonLabel } from "@/lib/retention";
import {
  subscriptionCycles,
  firstCycle,
  cycleEstimate,
} from "@/lib/subscription-cycles";
const statusDescription: Record<Status, string> = {
  Ativa: "Recebimentos programados. Você pode pular uma entrega, pausar ou cancelar.",
  Pausada: "Recebimentos interrompidos temporariamente. Reative para voltar a receber.",
  Cancelada: "Sem novos recebimentos ou cobranças. Produtos e histórico preservados para reativação.",
};
export function SubscriptionList() {
  const { state, ready, setState } = useStore();
  const [filter, setFilter] = useState("Todas");
  const planned = planRecurringDeliveries(state.subscriptions, saoPauloToday(), undefined, undefined, state.deliveryConsolidations, state.deliveryAdjustments);
  const nextDelivery = (id: string, frequency: SubscriptionItem["frequency"]) => planned.find((delivery) => delivery.subscriptionId === id && delivery.frequency === frequency);
  const countCycles = (subscriptions: typeof state.subscriptions) => subscriptions.reduce(
    (count, subscription) => count + subscriptionCycles(subscription.items, subscription.date, subscription.period, subscription.cycleDeliveries).length, 0,
  );
  const visible = state.subscriptions.filter(
    (s) =>
      filter === "Todas" ||
      s.status ===
        (
          {
            Ativas: "Ativa",
            Pausadas: "Pausada",
            Canceladas: "Cancelada",
          } as Record<string, string>
        )[filter],
  );
  return (
    <main className="container">
      <Breadcrumb
        items={[{ label: "Minha conta" }, { label: "Minhas compras recorrentes" }]}
      />
      <PageHeading
        title="Minhas compras recorrentes"
        description="Suas recorrências, organizadas por nome e endereço."
        action={
          <Link className="btn primary" href="/assinatura/configurar" onClick={() => {
            setState((current) => ({
              ...current,
              draft: {
                ...current.draft,
                name: undefined,
                source: "catalog",
                removedProductIds: [],
                discoveredProductIds: [],
                items: [],
                frequencyPending: [],
                cycleDeliveries: undefined,
                date: firstDeliveryWindow().min,
              },
            }));
          }}>
            <Plus size={17} />
            Nova compra recorrente
          </Link>
        }
      />
      <SubscriptionAccountNav />
      <div className="account-banner">
        <div className="banner-icon">
          <Repeat2 size={30} />
        </div>
        <div>
          <h2>Menos lembretes. Mais tempo para você.</h2>
          <p>
            Para endereços diferentes, mantenha recorrências separadas. Use nomes como
            “Casa · Café da manhã” e “Trabalho · Reposição” para diferenciá-las.
          </p>
        </div>
        <span>
          <CalendarDays size={44} />
        </span>
      </div>
      <DeliveryConsolidationOptions />
      <div className="tabs" role="tablist" aria-label="Filtrar compras recorrentes">
        {["Todas", "Ativas", "Pausadas", "Canceladas"].map((f) => (
          <button
            role="tab"
            aria-selected={f === filter}
            className={f === filter ? "selected" : ""}
            key={f}
            onClick={() => setFilter(f)}
          >
            {f}{" "}
            <span>
              {f === "Todas"
                ? countCycles(state.subscriptions)
                : countCycles(state.subscriptions.filter(
                    (s) =>
                      s.status ===
                      (
                        {
                          Ativas: "Ativa",
                          Pausadas: "Pausada",
                          Canceladas: "Cancelada",
                        } as Record<string, string>
                      )[f],
                  ))}
            </span>
          </button>
        ))}
      </div>
      {!ready ? (
        <div className="loading">Carregando suas compras recorrentes…</div>
      ) : visible.length ? (
        <div className="subscription-grid">
          {visible.flatMap((s) => subscriptionCycles(s.items, s.date, s.period, s.cycleDeliveries).map((cycle) => {
            const address = state.addresses.find((item) => item.id === s.addressId);
            const upcoming = nextDelivery(s.id, cycle.frequency);
            const nextAddress = upcoming && upcoming.addressId !== s.addressId ? state.addresses.find((item) => item.id === upcoming.addressId) : undefined;
            return (
            <article className="panel subscription-card" key={`${s.id}-${cycle.frequency}`} aria-label={`Compra recorrente #${s.id} · ${cycle.frequency}`}>
              <div className="section-title">
                <span className="subscription-number">COMPRA RECORRENTE #{s.id}</span>
                <Badge status={s.status} />
              </div>
              <p className="subscription-status-description">{statusDescription[s.status]}</p>
              <div className="subscription-card-name"><h2>{s.name}</h2><SubscriptionRename subscription={s} contextual /></div>
              <section className="subscription-card-address" aria-label="Endereço da recorrência">
                <MapPin size={18} />
                <div><h3>Endereço padrão · {address?.label}</h3><p>{address?.street}<br />{address?.city}</p>{nextAddress && <p className="subscription-address-exception"><strong>Somente na próxima entrega:</strong> {nextAddress.label} · {nextAddress.street}</p>}</div>
              </section>
              <h3 className="subscription-cycle-frequency">{cycle.frequency}</h3>
              <p className="subscription-cycle-count">{(nextDelivery(s.id, cycle.frequency)?.items ?? cycle.items).length} {(nextDelivery(s.id, cycle.frequency)?.items ?? cycle.items).length === 1 ? "produto" : "produtos"}</p>
              <div className="subscription-cycle-products"><ItemList items={nextDelivery(s.id, cycle.frequency)?.items ?? cycle.items} recurring={false} /></div>
              {s.paymentStatus === "Recusado" && (
                <div className="inline-alert">
                  <AlertTriangle size={15} />
                  {s.status === "Ativa" ? "Atualize o cartão para continuar recebendo." : "Há uma pendência de pagamento registrada."}
                </div>
              )}
              {s.status === "Pausada" && (
                <div className="inline-warning">
                  Pausada até {dateLabel(s.pausedUntil || s.date)}
                </div>
              )}
              <div className="card-stats">
                <div>
                  <span>{s.status === "Pausada" ? "Retomada prevista" : "Próxima entrega"}</span>
                  <strong>
                    {s.status === "Cancelada" ? "Sem entregas" : dateLabel(s.status === "Pausada" ? s.pausedUntil || cycle.date : nextDelivery(s.id, cycle.frequency)?.date ?? cycle.date)}
                  </strong>
                </div>
                <div>
                  <span>{s.status === "Ativa" ? "Valor estimado" : "Cobranças programadas"}</span>
                  <strong>
                    {s.status === "Ativa" ? money((nextDelivery(s.id, cycle.frequency)?.totalCents ?? Math.round(total(cycle.items) * 100) + recurringFreightCents(Math.round(total(cycle.items) * 100))) / 100) : s.status === "Pausada" ? "Em pausa" : "Nenhuma"}
                  </strong>
                </div>
              </div>
              {nextDelivery(s.id, cycle.frequency)?.consolidationId && <p className="consolidation-shared-note">{nextDelivery(s.id, cycle.frequency)?.sharedFreight ? "Entrega reunida · inclui parcela do frete compartilhado." : "Entrega ajustada · frete recalculado."}</p>}
              {s.status === "Ativa" && <UpcomingDeliveries cycles={[cycle]} from={saoPauloToday()} datesByFrequency={deliveryDates(planned, s.id)} />}
              {s.status === "Ativa" && nextDelivery(s.id, cycle.frequency) && <Link prefetch={false} className="text-action pre-delivery-card-link" href={deliveryReviewHref(nextDelivery(s.id, cycle.frequency)!)}>Revisar próxima entrega</Link>}
              {s.status !== "Ativa" && <Link className="btn secondary subscription-reactivate-link" href={"/minhas-assinaturas/" + s.id + "#acoes-assinatura"}><Repeat2 size={17} /> Reativar</Link>}
              <Link className="card-link" href={"/minhas-assinaturas/" + s.id}>
                Ver detalhes <ArrowRight size={17} />
              </Link>
            </article>
            );
          }))}
        </div>
      ) : (
        <EmptyState
          title="Nenhuma compra recorrente por aqui"
          description="Suas compras recorrentes com este status aparecerão aqui."
        />
      )}
      <p className="account-help">
        <Settings2 size={17} /> Você pode editar, pausar ou cancelar sua
        compra recorrente quando precisar. Pausar e cancelar preservam seus
        produtos e seu histórico; você pode reativar depois.
      </p>
    </main>
  );
}
type Action =
  "pause" | "skip" | "cancel" | "reactivate" | "clear-history" | "payment" | "delivery" | "substitute" | null;
export function SubscriptionDetail({
  id,
  operation = false,
  cycleFrequency,
}: {
  id: string;
  operation?: boolean;
  cycleFrequency?: string;
}) {
  const { state, ready, updateSubscription, notify } = useStore();
  const original = state.subscriptions.find((s) => s.id === id);
  const allCycles = original ? subscriptionCycles(original.items, original.date, original.period, original.cycleDeliveries) : [];
  const selectedCycle = !operation ? allCycles.find((cycle) => cycle.frequency === cycleFrequency) ?? firstCycle(allCycles) : undefined;
  const s = original && selectedCycle ? {
    ...original, items: selectedCycle.items, date: selectedCycle.date, period: selectedCycle.period,
    cycleDeliveries: { [selectedCycle.frequency]: { date: selectedCycle.date, period: selectedCycle.period } },
  } : original;
  const cycleQuery = selectedCycle && allCycles.length > 1 ? "?ciclo=" + encodeURIComponent(selectedCycle.frequency) : "";
  const [action, setAction] = useState<Action>(null);
  const [pauseDays, setPauseDays] = useState("30");
  const [pauseDate, setPauseDate] = useState(() => addDays(saoPauloToday(), 30));
  const [payment, setPayment] = useState("");
  const [delivery, setDelivery] = useState({
    addressId: "",
    date: "",
    period: "",
  });
  const [reason, setReason] = useState<CancellationReasonCode>("not-informed");
  const [cancellationComment, setCancellationComment] = useState("");
  const [historyAcknowledged, setHistoryAcknowledged] = useState(false);
  const [reactivation, setReactivation] = useState({ date: "", period: "08h às 12h" });
  if (!ready) return <main className="container loading">Carregando…</main>;
  if (!s)
    return (
      <main className="container">
        <EmptyState
          title="Compra recorrente não encontrada"
          description="Confira suas compras recorrentes para continuar."
        />
      </main>
    );
  const groupedCycles = subscriptionCycles(
    s.items,
    s.date,
    s.period,
    s.cycleDeliveries,
  );
  const planned = planRecurringDeliveries(state.subscriptions, saoPauloToday(), undefined, undefined, state.deliveryConsolidations, state.deliveryAdjustments);
  const nextCycles = groupedCycles.map((cycle) => ({
    ...cycle,
    date: nextCycle(cycle.items, planned.find((delivery) => delivery.subscriptionId === id && delivery.frequency === cycle.frequency)?.scheduledDate ?? cycle.date),
  }));
  const nextDeliveries = groupedCycles.map((cycle) => planned.find((delivery) => delivery.subscriptionId === id && delivery.frequency === cycle.frequency)).filter((delivery) => delivery !== undefined);
  const nextDelivery = [...nextDeliveries].sort((a, b) => a.date.localeCompare(b.date))[0];
  const address = state.addresses.find((a) => a.id === (nextDelivery?.addressId ?? s.addressId));
  const card = state.payments.find((p) => p.id === (nextDelivery?.paymentId ?? s.paymentId));
  const actualDate = nextDelivery?.date ?? s.date;
  const skippedDate = firstCycle(nextCycles)?.date ?? nextCycle(s.items, s.date);
  const unavailable = s.items.find(
    (i) =>
      productById(i.productId).stock === 0 && !i.substituteId && !i.skipOnce,
  );
  const locked = s.status === "Cancelada";
  const save = (
    patch: Parameters<typeof updateSubscription>[1],
    message: string,
    cancellation?: Parameters<typeof updateSubscription>[3],
  ) => {
    if (selectedCycle && original) {
      const items = patch.items ? [
        ...original.items.filter((item) => item.frequency !== selectedCycle.frequency), ...patch.items,
      ] : original.items;
      const cycleDeliveries = {
        ...Object.fromEntries(allCycles.map((cycle) => [cycle.frequency, { date: cycle.date, period: cycle.period }])),
        ...patch.cycleDeliveries,
        [selectedCycle.frequency]: {
          date: patch.date ?? patch.cycleDeliveries?.[selectedCycle.frequency]?.date ?? s.date,
          period: patch.period ?? patch.cycleDeliveries?.[selectedCycle.frequency]?.period ?? s.period,
        },
      };
      const next = firstCycle(subscriptionCycles(items, original.date, original.period, cycleDeliveries));
      updateSubscription(id, { ...patch, items, cycleDeliveries, date: next.date, period: next.period }, message, cancellation);
    } else updateSubscription(id, patch, message, cancellation);
    setAction(null);
    notify(`“${patch.name ?? s.name}”: ${message}`);
  };
  const reactivate = () => {
    const date = nextCycle(s.items, saoPauloToday());
    if (s.status === "Pausada") {
      save({ status: "Ativa", pausedUntil: undefined, date }, "Compra recorrente reativada com sucesso. Próxima entrega prevista para " + dateLabel(date) + ".");
    } else if (s.status === "Cancelada") {
      setReactivation({ date, period: s.period });
      setAction("reactivate");
    }
  };
  return (
    <main className="container">
      <Breadcrumb
        items={[
          {
            label: operation ? "Operação" : "Minhas compras recorrentes",
            href: operation ? "/operacao" : "/minhas-assinaturas",
          },
          { label: "Compra recorrente #" + id },
        ]}
      />
      <PageHeading
        title={"Compra recorrente #" + id}
        description={s.name + (selectedCycle ? " · " + selectedCycle.frequency : "")}
        action={<Badge status={s.status} />}
      />
      <nav className="subscription-primary-actions" id="acoes-assinatura" aria-label="Ações principais da assinatura">
        {!locked && <Link prefetch={false} className={"btn " + (s.status === "Ativa" ? "primary" : "secondary")} href={"/minhas-assinaturas/" + id + "/editar" + cycleQuery}><Pencil size={18} /> Editar</Link>}
        {!locked && <button className="btn secondary" type="button" aria-label="Pular próxima entrega" disabled={s.status !== "Ativa"} onClick={() => setAction("skip")}><SkipForward size={18} /> Pular próxima</button>}
        {s.status === "Ativa" ? <button className="btn secondary" type="button" aria-label="Pausar compra recorrente" onClick={() => setAction("pause")}><Pause size={18} /> Pausar</button> : <button className="btn primary" type="button" aria-label="Reativar compra recorrente" onClick={reactivate}><Repeat2 size={18} /> Reativar</button>}
        {!locked && <button className="btn secondary subscription-cancel-primary" type="button" aria-label="Cancelar compra recorrente" onClick={() => { setReason("not-informed"); setCancellationComment(""); setAction("cancel"); }}><XCircle size={18} /> Cancelar</button>}
      </nav>
      {s.status === "Ativa" && <div className="notice subscription-state-notice" role="region" aria-label="Estado da assinatura"><Check size={22} /><span><strong>Assinatura ativa</strong><br />{statusDescription.Ativa}</span></div>}
      {s.paymentStatus === "Recusado" && (
        <div className="notice danger-notice">
          <AlertTriangle />
          <span>
            <strong>Não conseguimos aprovar seu pagamento.</strong>
            <br />
            {s.status === "Ativa" ? "Atualize o cartão para que sua próxima entrega siga como planejado." : `Há uma pendência de pagamento registrada. A assinatura permanece ${s.status.toLocaleLowerCase("pt-BR")}.`}
          </span>
          <Button
            variant="secondary"
            onClick={() => {
              setPayment(s.paymentId);
              setAction("payment");
            }}
          >
            Atualizar cartão
          </Button>
        </div>
      )}
      {s.status === "Pausada" && (
        <div className="notice warning-notice" role="region" aria-label="Estado da assinatura">
          <Pause />
          <span>
            <strong>Assinatura pausada até {dateLabel(s.pausedUntil || s.date)}.</strong><br />
            Entregas e cobranças interrompidas temporariamente. Seus produtos e histórico estão preservados. Você pode reativar antes da retomada prevista.
          </span>
        </div>
      )}
      {s.status === "Cancelada" && (
        <div className="notice canceled-notice" role="region" aria-label="Estado da assinatura">
          <Repeat2 />
          <span>
            <strong>Cancelada: sem novas cobranças ou entregas.</strong><br />
            Seus produtos, preferências e histórico estão preservados. Reative quando quiser voltar a receber.
          </span>
        </div>
      )}
      <div className="detail-overview">
        <div>
          <CalendarDays />
          <span>
            {s.status === "Pausada" ? "Retomada prevista" : "Próxima entrega"}
            <strong>
              {locked ? "Sem entregas agendadas" : dateLabel(s.status === "Pausada" ? s.pausedUntil || s.date : actualDate)}
            </strong>
          </span>
        </div>
        <div>
          <Repeat2 />
          <span>
            {s.status === "Ativa" ? "Valor estimado" : "Cobranças programadas"}
            <strong>
              {s.status !== "Ativa" ? s.status === "Pausada" ? "Em pausa" : "Nenhuma" : money(
                nextDeliveries.length ? nextDeliveries.reduce((sum, delivery) => sum + delivery.totalCents, 0) / 100 : s.cycleDeliveries
                  ? cycleEstimate(groupedCycles)
                  : total(s.items) + recurringFreightCents(Math.round(total(s.items) * 100)) / 100,
              )}
            </strong>
          </span>
        </div>
        <div>
          <Package />
          <span>
            Itens na compra recorrente<strong>{s.items.length} produtos</strong>
          </span>
        </div>
        <Link prefetch={false} href={"/minhas-assinaturas/" + id + "/historico"}>
          <History size={18} />
          Ver histórico
          <ChevronRight size={15} />
        </Link>
      </div>
      <DeliveryConsolidationOptions subscriptionIds={[id]} />
      <div className="content-grid detail-layout">
        <div>
          <section className="panel section-panel">
            <div className="section-title">
              <h2>Próximo ciclo</h2>
              <span className="muted">
                {locked
                  ? "Cancelado"
                  : s.status === "Pausada"
                    ? "Em pausa"
                    : "Tudo no seu tempo"}
              </span>
            </div>
            {s.status === "Ativa" && s.cycleDeliveries && groupedCycles.length > 1 && (
              <div className="saved-cycle-list">
                {groupedCycles.map((cycle) => (
                  <p key={cycle.frequency}>
                    <strong>{cycle.frequency}</strong> · {dateLabel(cycle.date)}{" "}
                    · {cycle.period} · {money(total(cycle.items) + recurringFreightCents(Math.round(total(cycle.items) * 100)) / 100)}
                  </p>
                ))}
              </div>
            )}
            {nextDelivery?.consolidationId && <p className="consolidation-shared-note">{nextDelivery.sharedFreight ? "Entrega reunida" : "Entrega ajustada"} em {dateLabel(actualDate)} · {nextDelivery.period}. {nextDelivery.sharedFreight ? "O valor inclui sua parcela do frete compartilhado." : "O frete foi recalculado para esta recorrência."}</p>}
            {s.status === "Ativa" && <UpcomingDeliveries cycles={groupedCycles} from={saoPauloToday()} datesByFrequency={deliveryDates(planned, id)} />}
            {nextDelivery && <Link prefetch={false} className="btn secondary pre-delivery-card-link" href={deliveryReviewHref(nextDelivery)}>Abrir central pré-entrega</Link>}
            {s.status === "Ativa" && <><div className="cycle-steps">
              {[
                [Check, "Revisão dos produtos", -5],
                [Settings2, "Período para alterações", -3],
                [CreditCard, "Cobrança", -2],
                [Package, "Separação", -1],
                [Truck, "Entrega", 0],
              ].map(([Icon, label, offset], i) => {
                const I = Icon as typeof Check;
                return (
                  <div
                    key={i}
                    className={i === 1 ? "current" : i === 0 ? "complete" : ""}
                  >
                    <div>
                      <I size={18} />
                    </div>
                    <strong>{String(label)}</strong>
                    <small>{dateLabel(addDays(actualDate, Number(offset)))}</small>
                  </div>
                );
              })}
            </div>
            <p className="cycle-note">
              Você pode ajustar seus produtos até{" "}
              {dateLabel(addDays(actualDate, -3))}, antes da cobrança.
            </p></>}
            {s.status !== "Ativa" && <p className="cycle-note">{s.status === "Pausada" ? "As entregas e cobranças estão em pausa. Reative para voltar a receber seus produtos." : "Este ciclo está cancelado. Novas entregas e cobranças dependem da reativação."}</p>}
          </section>
          {unavailable && s.status === "Ativa" && (
            <div className="availability panel">
              <AlertTriangle size={23} />
              <div>
                <h3>
                  {productById(unavailable.productId).name} está temporariamente
                  indisponível.
                </h3>
                <p>Escolha como prefere seguir nesta entrega.</p>
                <div className="inline-actions">
                  <button
                    onClick={() =>
                      save(
                        {
                          items: s.items.map((i) =>
                            i.productId === unavailable.productId
                              ? { ...i, skipOnce: true }
                              : i,
                          ),
                        },
                        "Produto removido apenas deste ciclo.",
                      )
                    }
                  >
                    Remover deste ciclo
                  </button>
                  <button onClick={() => setAction("substitute")}>
                    Escolher substituto <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </div>
          )}
          <section className="panel section-panel">
            <div className="section-title">
              <h2>Produtos da compra recorrente</h2>
              {!locked && (
                <Link prefetch={false} href={"/minhas-assinaturas/" + id + "/editar" + cycleQuery}>
                  Editar produtos
                </Link>
              )}
            </div>
            <ItemList items={s.items} />
            <div className="detail-subtotal">
              <span>Subtotal dos produtos</span>
              <strong>{money(total(s.items))}</strong>
            </div>
          </section>
          <div className="review-grid">
            <section className="panel section-panel">
              <div className="section-title">
                <h2>
                  <MapPin size={18} />
                  Entrega
                </h2>
                {!locked && (
                  <button
                    onClick={() => {
                      setDelivery({
                        addressId: s.addressId,
                        date: s.date,
                        period: s.period,
                      });
                      setAction("delivery");
                    }}
                  >
                    Alterar entrega
                  </button>
                )}
              </div>
              <strong>{address?.label}</strong>
              <p>
                {address?.street}
                <br />
                {address?.city} · {address?.zip}
              </p>
              <p>{nextDelivery?.period ?? s.period}</p>
            </section>
            <section className="panel section-panel">
              <div className="section-title">
                <h2>
                  <CreditCard size={18} />
                  Pagamento
                </h2>
                {!locked && (
                  <button
                    onClick={() => {
                      setPayment(s.paymentId);
                      setAction("payment");
                    }}
                  >
                    Alterar pagamento
                  </button>
                )}
              </div>
              <strong>
                {card?.brand} •••• {card?.last4}
              </strong>
              <p>
                {card?.holder}
                <br />
                Validade {card?.expiry}
              </p>
              <p className="muted">{s.status === "Ativa" ? "Cobrança automática a cada ciclo." : "Cartão salvo. Novas cobranças dependem da reativação."}</p>
            </section>
          </div>
          {operation && (
            <section className="panel section-panel">
              <h2>Cliente e eventos</h2>
              <p>{state.customer ? `${state.customer.firstName} ${state.customer.lastName} · ${state.customer.email}` : "Cliente não identificado"}</p>
              {s.events.map((event, i) => (
                <p key={i}>• {event}</p>
              ))}
              <h3>Últimas cobranças</h3>
              {s.history.map((c) => (
                <p key={c.id}>
                  {dateLabel(c.date)} · {c.status} · {money(c.amount)}
                </p>
              ))}
            </section>
          )}
        </div>
        <aside className="panel management">
          <h2>Configurações da recorrência</h2>
          <p>Nome e frequência dos próximos ciclos.</p>
          <SubscriptionRename subscription={s} />
          {!locked && (
            <>
              <Link prefetch={false} href={"/minhas-assinaturas/" + id + "/editar" + cycleQuery}>
                <Repeat2 size={18} />
                Alterar frequência
                <ChevronRight size={15} />
              </Link>
            </>
          )}
          <div className="notice">
            <Repeat2 size={20} />
            Pausar ou cancelar preserva seus produtos e seu histórico.
          </div>
          {locked && (
            <details className="subscription-advanced">
              <summary>Opções avançadas</summary>
              <p>Limpeza excepcional de registros. O cancelamento já interrompeu as próximas entregas e cobranças e preservou seu histórico.</p>
              <p>Excluir o histórico é uma ação permanente. Os produtos e a possibilidade de reativação são mantidos.</p>
              <button type="button" className="history-delete-action" disabled={!s.history.length && !s.events.length} onClick={() => {
                setHistoryAcknowledged(false);
                setAction("clear-history");
              }}><Trash2 size={16} /> Excluir histórico</button>
            </details>
          )}
        </aside>
      </div>
      {action && (
        <Modal
          title={
            {
              pause: "Pausar sua compra recorrente?",
              skip: "Pular próxima entrega?",
              cancel: "Cancelar compra recorrente?",
              reactivate: "Reativar compra recorrente?",
              "clear-history": "Excluir histórico?",
              payment: "Alterar pagamento",
              delivery: "Alterar entrega",
              substitute: "Um substituto para seu café",
            }[action]
          }
          onClose={() => setAction(null)}
        >
          {action === "reactivate" && (
            <>
              <p>A próxima entrega foi calculada a partir de hoje, conforme a frequência já selecionada. Confira a data e o período para voltar a receber os mesmos produtos e quantidades. Seu histórico será mantido.</p>
              <ItemList items={s.items} />
              <DeliveryOptions date={reactivation.date} period={reactivation.period} minDate={firstDeliveryWindow().min} onChange={(change) => setReactivation((current) => ({ ...current, ...change }))} />
              {s.paymentStatus === "Recusado" && <p className="inline-alert">Há um pagamento recusado. Atualize o cartão após reativar para liberar os próximos recebimentos.</p>}
              <div className="modal-actions">
                <Button variant="secondary" onClick={() => setAction(null)}>Manter cancelada</Button>
                <Button disabled={!validSubscriptionDelivery(reactivation.date, firstDeliveryWindow().min) || !reactivation.period || !s.items.length} onClick={() => {
                  if (!validSubscriptionDelivery(reactivation.date, firstDeliveryWindow().min) || !reactivation.period || !s.items.length) return;
                  save({
                    status: "Ativa", pausedUntil: undefined,
                    date: reactivation.date, period: reactivation.period,
                    cycleDeliveries: Object.fromEntries(groupedCycles.map((cycle) => [cycle.frequency, { date: reactivation.date, period: reactivation.period }])),
                  }, "Compra recorrente reativada com sucesso.");
                }}>Confirmar reativação</Button>
              </div>
            </>
          )}
          {action === "clear-history" && locked && (
            <>
              <p>Os registros de ciclos e atividades desta compra recorrente serão excluídos permanentemente. Seus produtos e configurações serão mantidos.</p>
              <p>Os registros estruturados de cancelamento e reativação usados nos indicadores serão preservados.</p>
              <label className="history-delete-confirmation"><input type="checkbox" checked={historyAcknowledged} onChange={(event) => setHistoryAcknowledged(event.target.checked)} /> Entendo que o histórico excluído não poderá ser recuperado.</label>
              <div className="modal-actions">
                <Button variant="secondary" onClick={() => setAction(null)}>Manter histórico</Button>
                <Button variant="danger" disabled={!historyAcknowledged} onClick={() => {
                  if (!historyAcknowledged || s.status !== "Cancelada") return;
                  save({ history: [], events: [] }, "Histórico excluído. Compra recorrente mantida como cancelada.");
                }}>Excluir histórico permanentemente</Button>
              </div>
            </>
          )}
          {action === "pause" && (
            <>
              <p>Durante a pausa, nenhuma nova cobrança será realizada.</p>
              <div className="period-grid pause-grid">
                {["15", "30", "60", "date"].map((d) => (
                  <button
                    className={"period " + (pauseDays === d ? "chosen" : "")}
                    key={d}
                    onClick={() => setPauseDays(d)}
                  >
                    {d === "date" ? "Escolher data" : d + " dias"}
                  </button>
                ))}
              </div>
              {pauseDays === "date" && (
                <label>
                  Retomar em
                  <input
                    aria-label="Data de retomada"
                    type="date"
                    min={addDays(saoPauloToday(), 1)}
                    value={pauseDate}
                    onChange={(e) => setPauseDate(e.target.value)}
                  />
                </label>
              )}
              <div className="modal-actions">
                <Button variant="secondary" onClick={() => setAction(null)}>
                  Cancelar
                </Button>
                <Button
                  disabled={pauseDays === "date" && pauseDate < addDays(saoPauloToday(), 1)}
                  onClick={() => {
                    if (pauseDays === "date" && pauseDate < addDays(saoPauloToday(), 1)) return;
                    const date =
                      pauseDays === "date"
                        ? pauseDate
                        : addDays(saoPauloToday(), Number(pauseDays));
                    save(
                      {
                        status: "Pausada",
                        pausedUntil: date,
                        date: s.date < date ? date : s.date,
                      },
                      "Compra recorrente pausada até " + dateLabel(date) + ".",
                    );
                  }}
                >
                  Confirmar pausa
                </Button>
              </div>
            </>
          )}
          {action === "skip" && (
            <>
              <p>
                Esta entrega será pulada, sem cobrança. Os itens retomam suas
                frequências a partir da próxima data prevista.
              </p>
              <div className="skip-dates">
                <div>
                  Entrega atual<strong>{dateLabel(actualDate)}</strong>
                </div>
                <ArrowRight />
                <div>
                  Após pular<strong>{dateLabel(skippedDate)}</strong>
                </div>
              </div>
              <div className="modal-actions">
                <Button variant="secondary" onClick={() => setAction(null)}>
                  Voltar
                </Button>
                <Button
                  onClick={() =>
                    save(
                      {
                        date: skippedDate,
                        ...(s.cycleDeliveries
                          ? {
                              cycleDeliveries: Object.fromEntries(
                                nextCycles.map((cycle) => [
                                  cycle.frequency,
                                  { date: cycle.date, period: cycle.period },
                                ]),
                              ),
                            }
                          : {}),
                        items: s.items.map((i) => ({ ...i, skipOnce: false })),
                      },
                      "Próxima entrega pulada com sucesso.",
                    )
                  }
                >
                  Pular esta entrega
                </Button>
              </div>
            </>
          )}
          {action === "cancel" && (
            <>
              <p>
                Você deixará de receber os produtos desta compra recorrente. Não haverá
                novas cobranças. Seus produtos e histórico serão mantidos,
                e você poderá reativar quando quiser.
              </p>
              <label htmlFor="cancellation-reason">
                Motivo do cancelamento (opcional)
              </label>
              <select
                  id="cancellation-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value as CancellationReasonCode)}
                >
                  {CANCELLATION_REASONS.map((r) => (
                    <option key={r.code} value={r.code}>{r.label}</option>
                  ))}
              </select>
              <label>Quer acrescentar algo? (opcional)<textarea rows={3} maxLength={500} value={cancellationComment} onChange={(event) => setCancellationComment(event.target.value)} /></label>
              <div className="modal-actions">
                <Button variant="secondary" onClick={() => setAction(null)}>
                  Manter compra recorrente
                </Button>
                <Button
                  variant="danger"
                  onClick={() =>
                    save(
                      { status: "Cancelada", pausedUntil: undefined },
                      "Compra recorrente cancelada. Motivo: " + cancellationReasonLabel(reason) + ".",
                      { reasonCode: reason, comment: cancellationComment },
                    )
                  }
                >
                  Confirmar cancelamento
                </Button>
              </div>
            </>
          )}
          {action === "payment" && (
            <>
              <PaymentChoices value={payment} onChange={setPayment} />
              <Button
                onClick={() =>
                  save(
                    {
                      paymentId: payment,
                      paymentStatus: undefined,
                    },
                    "Forma de pagamento atualizada com sucesso.",
                  )
                }
              >
                Salvar pagamento
              </Button>
            </>
          )}
          {action === "delivery" && (
            <>
              <AddressChoices
                value={delivery.addressId}
                onChange={(addressId) =>
                  setDelivery((d) => ({ ...d, addressId }))
                }
              />
              <DeliveryOptions
                date={delivery.date}
                period={delivery.period}
                onChange={(patch) => setDelivery((d) => ({ ...d, ...patch }))}
              />
              <Button
                disabled={!delivery.date}
                onClick={() =>
                  save(delivery, "Entrega atualizada com sucesso.")
                }
              >
                Salvar entrega
              </Button>
            </>
          )}
          {action === "substitute" && (
            <>
              <p>Uma sugestão para manter seu café do dia a dia.</p>
              <div className="substitute-comparison">
                <div>
                  <img src="/products/cafe.svg" alt="Café original" />
                  <strong>Café torrado e moído</strong>
                  <small>Indisponível</small>
                </div>
                <ArrowRight />
                <div>
                  <img src="/products/cafe.svg" alt="Café substituto" />
                  <strong>Café seleção tradicional</strong>
                  <small>{money(26.9)} / un.</small>
                </div>
              </div>
              <p>
                Mesma quantidade e frequência. O valor do ciclo será
                recalculado.
              </p>
              <Button
                onClick={() =>
                  save(
                    {
                      items: s.items.map((i) =>
                        i.productId === "cafe"
                          ? { ...i, substituteId: "substituto" }
                          : i,
                      ),
                    },
                    "Substituto escolhido com sucesso.",
                  )
                }
              >
                Confirmar substituição
              </Button>
            </>
          )}
        </Modal>
      )}
    </main>
  );
}
export function EditSubscription({ id, cycleFrequency }: { id: string; cycleFrequency?: string }) {
  const { state, ready, updateSubscription, notify } = useStore();
  const router = useRouter();
  const sub = state.subscriptions.find((s) => s.id === id);
  const cycles = sub ? subscriptionCycles(sub.items, sub.date, sub.period, sub.cycleDeliveries) : [];
  const selectedCycle = cycles.find((cycle) => cycle.frequency === cycleFrequency) ?? firstCycle(cycles);
  const selectedItems = selectedCycle?.items ?? [];
  const cycleQuery = selectedCycle && cycles.length > 1 ? "?ciclo=" + encodeURIComponent(selectedCycle.frequency) : "";
  const [local, setLocal] = useState<SubscriptionItem[] | null>(null);
  const items = local ?? selectedItems;
  if (!ready) return <main className="container loading">Carregando…</main>;
  if (!sub || sub.status === "Cancelada")
    return (
      <main className="container">
        <EmptyState
          title="Compra recorrente indisponível para edição"
          description="Confira suas compras recorrentes para continuar."
        />
      </main>
    );
  const changed = JSON.stringify(items) !== JSON.stringify(selectedItems);
  const hasInvalidQuantity = items.some((item) => !Number.isInteger(item.quantity) || item.quantity < 1);
  const preview = { ...sub, items: [...sub.items.filter((item) => item.frequency !== selectedCycle?.frequency), ...items] };
  const previewDeliveries = planRecurringDeliveries(state.subscriptions.map((subscription) => subscription.id === id ? preview : subscription), saoPauloToday(), undefined, undefined, state.deliveryConsolidations, state.deliveryAdjustments);
  const previewCycles = subscriptionCycles(items, sub.date, sub.period, sub.cycleDeliveries);
  const previewFreight = previewCycles.reduce((sum, cycle) => sum + (previewDeliveries.find((delivery) => delivery.subscriptionId === id && delivery.frequency === cycle.frequency)?.freightCents ?? recurringFreightCents(Math.round(total(cycle.items) * 100))), 0);
  return (
    <main className="container">
      <Breadcrumb
        items={[
          { label: "Minhas compras recorrentes", href: "/minhas-assinaturas" },
          { label: "Compra recorrente #" + id, href: "/minhas-assinaturas/" + id + cycleQuery },
          { label: "Editar produtos" },
        ]}
      />
      <PageHeading
        title="Do seu jeito, a cada entrega"
        description="Adicione ou remova produtos e ajuste quantidades e frequências."
      />
      <div className="content-grid">
        <ProductEditor items={items} ids={selectedItems.map((item) => item.productId)} allowAllProducts onChange={setLocal} />
        <Summary
          items={items}
          description={sub.name}
          date={selectedCycle?.date}
          deliveryCost={previewFreight / 100}
          totalLabel={
            sub.cycleDeliveries &&
            subscriptionCycles(items, sub.date, sub.period, sub.cycleDeliveries)
              .length > 1
              ? "Estimativa dos primeiros ciclos"
              : undefined
          }
        >
          <div className="notice">
            {changed
              ? "Você tem alterações para salvar."
              : "Nenhuma alteração até agora."}
            <br />
            {selectedItems.length} → {items.length} produtos
            <br />
            {money(total(selectedItems))} → {money(total(items))}
          </div>
          <Button
            disabled={!items.length || !changed || hasInvalidQuantity}
            onClick={() => {
              if (hasInvalidQuantity) return;
              updateSubscription(
                id,
                { items: [...sub.items.filter((item) => item.frequency !== selectedCycle?.frequency), ...items] },
                "Produtos e frequências atualizados.",
              );
              notify(`“${sub.name}”: compra recorrente atualizada com sucesso.`);
              router.push("/minhas-assinaturas/" + id + cycleQuery);
            }}
          >
            Salvar alterações
          </Button>
          {hasInvalidQuantity && <p className="frequency-required-message" role="status">Escolha pelo menos 1 unidade de cada produto selecionado ou remova-o da compra recorrente para salvar.</p>}
          <Link className="back-link" href={"/minhas-assinaturas/" + id + cycleQuery}>
            Voltar sem salvar
          </Link>
        </Summary>
      </div>
    </main>
  );
}
export function SubscriptionHistory({ id }: { id: string }) {
  const { state, ready } = useStore();
  const sub = state.subscriptions.find((s) => s.id === id);
  const [cycle, setCycle] = useState<string | null>(null);
  if (!ready) return <main className="container loading">Carregando…</main>;
  if (!sub)
    return (
      <main className="container">
        <EmptyState
          title="Compra recorrente não encontrada"
          description="Volte para Minhas Compras recorrentes."
        />
      </main>
    );
  const selected = sub.history.find((c) => c.id === cycle);
  return (
    <main className="container narrow">
      <Breadcrumb
        items={[
          { label: "Minhas compras recorrentes", href: "/minhas-assinaturas" },
          { label: "Compra recorrente #" + id, href: "/minhas-assinaturas/" + id },
          { label: "Histórico" },
        ]}
      />
      <PageHeading
        title="Uma história de praticidade"
        description={"Histórico da compra recorrente #" + id}
      />
      <section className="panel section-panel">
        <h2>Entregas e pagamentos</h2>
        {sub.history.length ? (
          <div className="history-timeline">
            {sub.history.map((c) => (
              <button key={c.id} onClick={() => setCycle(c.id)}>
                <span className="timeline-dot">
                  <Check size={16} />
                </span>
                <div>
                  <small>{dateLabel(c.date)}</small>
                  <h3>{c.status}</h3>
                  <p>Ciclo da compra recorrente #{id}</p>
                </div>
                <strong>{money(c.amount)}</strong>
                <ChevronRight size={18} />
              </button>
            ))}
          </div>
        ) : (
          <p>
            A primeira entrega ainda não aconteceu. Os ciclos concluídos
            aparecerão aqui.
          </p>
        )}
      </section>
      <section className="panel section-panel">
        <h2>Atividade da compra recorrente</h2>
        {sub.events.map((event, i) => (
          <p key={i} className="event-row">
            <Repeat2 size={16} />
            {event}
          </p>
        ))}
      </section>
      <Link className="btn secondary" href={"/minhas-assinaturas/" + id}>
        Voltar para compra recorrente
      </Link>
      {selected && (
        <Modal
          title={"Detalhes do ciclo · " + dateLabel(selected.date)}
          onClose={() => setCycle(null)}
        >
          <p>
            Status: <strong>{selected.status}</strong>
          </p>
          <p>
            Valor registrado: <strong>{money(selected.amount)}</strong>
          </p>
          <p>Compra recorrente #{id} · Pagamento com cartão salvo.</p>
          <div className="notice">
            Registro histórico de demonstração. Alterações atuais nos produtos
            não modificam os valores deste ciclo.
          </div>
          <Button onClick={() => setCycle(null)}>Fechar detalhes</Button>
        </Modal>
      )}
    </main>
  );
}
