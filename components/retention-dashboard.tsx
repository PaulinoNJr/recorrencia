"use client";
import { useState } from "react";
import Link from "next/link";
import { churnMetrics, cancellationReasonLabel } from "@/lib/retention";
import { saoPauloToday } from "@/lib/delivery-date";
import { dateLabel } from "@/lib/utils";
import { useStore } from "./store";
import { useToday } from "./use-today";

const percent = (value: number | null) => value === null ? "—" : new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 }).format(value);

export function RetentionDashboard() {
  const { state, ready } = useStore();
  const today = useToday();
  const [selectedMonth, setSelectedMonth] = useState("");
  const month = selectedMonth || today.slice(0, 7);
  const metrics = churnMetrics(state.subscriptions, month);
  if (!ready) return <section className="panel retention-dashboard"><p>Carregando indicadores de churn…</p></section>;
  const startDay = metrics.measurementStart ? saoPauloToday(new Date(metrics.measurementStart)) : undefined;
  const stats = [
    ["Base inicial", metrics.base, "Recorrências ativas e pausadas no início da janela medida."],
    ["Perdas da base inicial", metrics.losses, "Recorrências dessa base que cancelaram, contadas uma vez."],
    ["Churn bruto", percent(metrics.churn), "Perdas da base inicial ÷ base inicial × 100."],
    ["Cancelamentos registrados", metrics.cancellations.length, "Todos os cancelamentos do período, inclusive de novas recorrências e recancelamentos."],
  ];
  return <section className="panel retention-dashboard" aria-labelledby="retention-title">
    <div className="retention-heading"><div><h2 id="retention-title">Churn por motivo</h2><p>Cancelamentos de recorrências, com motivos padronizados e acompanhamento mensal.</p></div><label>Mês de análise<input type="month" value={month} min={startDay?.slice(0, 7)} max={today.slice(0, 7)} onChange={(event) => setSelectedMonth(event.target.value)} /></label></div>
    <p className="retention-measurement">{startDay ? `Medição iniciada em ${dateLabel(startDay)}. No primeiro mês, a base inicial é a fotografia desse momento. Os meses seguintes usam a base do primeiro dia.` : "A medição começará quando houver uma recorrência."} Indicadores limitados às recorrências deste navegador.</p>
    <div className="retention-stats">{stats.map(([label, value, description]) => <article key={label} aria-label={String(label)}><h3>{label}</h3><strong>{value}</strong><p>{description}</p></article>)}</div>
    {metrics.base === 0 && <p className="notice">Sem base inicial elegível neste período. A taxa de churn não pode ser calculada; cancelamentos registrados continuam disponíveis abaixo.</p>}
    <p className="mobile-table-title" aria-hidden="true">Distribuição dos cancelamentos e contribuição para o churn bruto</p>
    <p className="mobile-table-hint">Deslize a tabela para ver todos os indicadores.</p>
    <div className="retention-table-scroll" tabIndex={0} role="region" aria-label="Tabela de churn por motivo"><table><caption>Distribuição dos cancelamentos e contribuição para o churn bruto</caption><thead><tr><th scope="col">Motivo</th><th scope="col">Cancelamentos</th><th scope="col">Participação nos cancelamentos</th><th scope="col">Perdas da base inicial</th><th scope="col">Churn da base por motivo</th></tr></thead><tbody>{metrics.reasons.map((reason) => <tr key={reason.code}><th scope="row">{reason.label}</th><td>{reason.count}</td><td>{percent(reason.share)}</td><td>{reason.lost}</td><td>{percent(reason.churn)}</td></tr>)}</tbody><tfoot><tr><th scope="row">Total</th><td>{metrics.cancellations.length}</td><td>{metrics.cancellations.length ? "100%" : "—"}</td><td>{metrics.losses}</td><td>{percent(metrics.churn)}</td></tr></tfoot></table></div>
    <p className="retention-method">Uma recorrência que cancela mais de uma vez entra uma vez nas perdas da base, atribuída ao primeiro motivo do período. Cada cancelamento entra na distribuição de motivos. Novas recorrências do período não entram no numerador nem no denominador do churn da base inicial.</p>
    <p className="retention-method">Reativações registradas no período: <strong>{metrics.reactivations}</strong>. Elas preservam os cancelamentos anteriores e não reduzem o churn bruto. Pausas não são cancelamentos.</p>
    {metrics.legacyCanceled > 0 && <p className="retention-measurement">{metrics.legacyCanceled} {metrics.legacyCanceled === 1 ? "recorrência já estava cancelada" : "recorrências já estavam canceladas"} antes da medição. Esses cancelamentos anteriores não têm data ou motivo estruturados e ficam fora dos indicadores do período.</p>}
    <details className="retention-records"><summary>Ver cancelamentos do período ({metrics.cancellations.length})</summary>{!metrics.cancellations.length ? <p>Nenhum cancelamento registrado neste período.</p> : <ul>{[...metrics.cancellations].reverse().map((event) => <li key={event.id}><Link href={`/operacao/assinaturas/${event.subscriptionId}`}>{event.name} · #{event.subscriptionId}</Link><p><time dateTime={event.occurredAt}>{dateLabel(saoPauloToday(new Date(event.occurredAt)))}</time> · {cancellationReasonLabel(event.reasonCode)}</p>{event.comment && <p>Comentário: {event.comment}</p>}</li>)}</ul>}</details>
  </section>;
}
