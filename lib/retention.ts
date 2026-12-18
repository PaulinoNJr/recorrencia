import type { CancellationInput, CancellationReasonCode, PrototypeState, RetentionEvent, Subscription } from "@/types";
import { saoPauloToday } from "./delivery-date";

export const CANCELLATION_REASONS: { code: CancellationReasonCode; label: string }[] = [
  { code: "price", label: "Preço dos produtos" },
  { code: "freight", label: "Valor do frete" },
  { code: "excess", label: "Produtos acumulados / frequência inadequada" },
  { code: "no-need", label: "Não preciso mais" },
  { code: "products", label: "Problema com os produtos" },
  { code: "delivery", label: "Problema com a entrega" },
  { code: "other", label: "Outro motivo" },
  { code: "not-informed", label: "Prefiro não informar" },
];
export const cancellationReasonLabel = (code: string) => CANCELLATION_REASONS.find((reason) => reason.code === code)?.label ?? "Prefiro não informar";
const normalizeReason = (code?: string): CancellationReasonCode => CANCELLATION_REASONS.find((reason) => reason.code === code)?.code ?? "not-informed";
const validTime = (value: string) => Number.isFinite(Date.parse(value));

// Legacy records start being measured now; do not infer past cancellations from prose.
export function withRetentionTracking(state: PrototypeState, now = new Date().toISOString()): PrototypeState {
  if (state.subscriptions.every((subscription) => subscription.retention)) return state;
  return { ...state, subscriptions: state.subscriptions.map((subscription) => subscription.retention ? subscription : {
    ...subscription, retention: { startedAt: now, initialStatus: subscription.status, events: [] },
  }) };
}

export function recordRetentionTransition(previous: Subscription, next: Subscription, now: string, input?: CancellationInput): Subscription {
  const retention = previous.retention ?? { startedAt: now, initialStatus: previous.status, events: [] };
  let event: RetentionEvent | undefined;
  const id = `${previous.id}:${now}:${retention.events.length}`;
  if (previous.status !== "Cancelada" && next.status === "Cancelada") {
    const comment = input?.comment?.normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 500) || undefined;
    event = { id, type: "cancellation", occurredAt: now, reasonCode: normalizeReason(input?.reasonCode), ...(comment ? { comment } : {}) };
  } else if (previous.status === "Cancelada" && next.status !== "Cancelada") {
    event = { id, type: "reactivation", occurredAt: now };
  }
  return event ? { ...next, retention: { ...retention, events: [...retention.events, event] } } : { ...next, retention };
}

export function churnMetrics(subscriptions: Subscription[], month: string, now = new Date().toISOString()) {
  const tracked = subscriptions.filter((subscription) => subscription.retention && validTime(subscription.retention.startedAt) && subscription.retention.startedAt <= now);
  const measurementStart = tracked.map((subscription) => subscription.retention!.startedAt).sort()[0];
  const monthStart = `${month}-01T03:00:00.000Z`;
  const start = measurementStart && measurementStart > monthStart ? measurementStart : monthStart;
  const selectedMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
  const inPeriod = (timestamp: string) => selectedMonth && validTime(timestamp) && timestamp >= start && timestamp <= now && saoPauloToday(new Date(timestamp)).slice(0, 7) === month;
  const cohort = new Set(tracked.filter((subscription) => {
    const tracking = subscription.retention!;
    if (!selectedMonth || tracking.startedAt > start || saoPauloToday(new Date(start)).slice(0, 7) !== month || start > now) return false;
    let live = tracking.initialStatus !== "Cancelada";
    for (const event of [...tracking.events].filter((entry) => validTime(entry.occurredAt) && entry.occurredAt < start).sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))) live = event.type === "reactivation";
    return live;
  }).map((subscription) => subscription.id));
  const cancellations = tracked.flatMap((subscription) => subscription.retention!.events.flatMap((event) => event.type === "cancellation" && inPeriod(event.occurredAt)
    ? [{ ...event, reasonCode: normalizeReason(event.reasonCode), subscriptionId: subscription.id, name: subscription.name }] : []))
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  const losses = new Map<string, typeof cancellations[number]>();
  for (const event of cancellations) if (cohort.has(event.subscriptionId) && !losses.has(event.subscriptionId)) losses.set(event.subscriptionId, event);
  const reasons = CANCELLATION_REASONS.map((reason) => {
    const count = cancellations.filter((event) => event.reasonCode === reason.code).length;
    const lost = [...losses.values()].filter((event) => event.reasonCode === reason.code).length;
    return { ...reason, count, share: cancellations.length ? count / cancellations.length : null, lost, churn: cohort.size ? lost / cohort.size : null };
  });
  return {
    measurementStart, start, base: cohort.size, losses: losses.size, churn: cohort.size ? losses.size / cohort.size : null,
    cancellations, reasons,
    legacyCanceled: tracked.filter((subscription) => subscription.retention!.initialStatus === "Cancelada").length,
    reactivations: tracked.reduce((count, subscription) => count + subscription.retention!.events.filter((event) => event.type === "reactivation" && inPeriod(event.occurredAt)).length, 0),
  };
}
