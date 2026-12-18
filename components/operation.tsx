"use client";
import Link from "next/link";
import { useStore } from "./store";
import { Breadcrumb } from "./shell";
import { PageHeading, Badge } from "./ui";
import { money, total, dateLabel } from "@/lib/utils";
import { subscriptionCycles, cycleEstimate } from "@/lib/subscription-cycles";
import { RetentionDashboard } from "./retention-dashboard";
export function Operation() {
  const { state } = useStore();
  const subscriptions = state.subscriptions;
  const stats = [
    [
      "Compras recorrentes ativas",
      subscriptions.filter((s) => s.status === "Ativa").length,
    ],
    [
      "Próximos ciclos",
      subscriptions.filter(
        (s) => s.status === "Ativa",
      ).length,
    ],
    [
      "Cobranças com falha",
      subscriptions.filter((s) => s.paymentStatus === "Recusado").length,
    ],
    [
      "Compras recorrentes pausadas",
      subscriptions.filter((s) => s.status === "Pausada").length,
    ],
    [
      "Recorrências canceladas agora",
      subscriptions.filter((s) => s.status === "Cancelada").length,
    ],
  ];
  return (
    <main className="container">
      <Breadcrumb items={[{ label: "Operação" }]} />
      <PageHeading
        eyebrow="COVABRA · VISÃO INTERNA"
        title="Operação de compras recorrentes"
        description="Uma visão dos próximos recebimentos e dos pontos que precisam de atenção."
      />
      <div className="ops-stats">
        {stats.map(([label, count]) => (
          <div className="panel" key={label}>
            <span>{label}</span>
            <strong>{count}</strong>
          </div>
        ))}
      </div>
      <RetentionDashboard />
      <section className="panel ops-table">
        <div className="ops-row table-header">
          <span>CLIENTE</span>
          <span>COMPRA RECORRENTE</span>
          <span>PRÓXIMO CICLO</span>
          <span>VALOR ESTIMADO</span>
          <span>STATUS</span>
        </div>
        {subscriptions.map((s) => (
          <Link
            className="ops-row"
            key={s.id}
            href={"/operacao/assinaturas/" + s.id}
          >
            <span><small className="ops-cell-label">Cliente</small>{state.customer ? `${state.customer.firstName} ${state.customer.lastName}` : "Cliente não identificado"}</span>
            <span><small className="ops-cell-label">Compra recorrente</small>#{s.id}<small className="ops-subscription-name">{s.name}</small></span>
            <span><small className="ops-cell-label">Próximo ciclo</small>{s.status === "Cancelada" ? "—" : dateLabel(s.date)}</span>
            <span>
              <small className="ops-cell-label">Valor estimado</small>
              {money(
                s.cycleDeliveries
                  ? cycleEstimate(
                      subscriptionCycles(
                        s.items,
                        s.date,
                        s.period,
                        s.cycleDeliveries,
                      ),
                    )
                  : total(s.items) + 9.9,
              )}
            </span>
            <div><small className="ops-cell-label">Status</small><Badge status={s.status} />{s.paymentStatus === "Recusado" && <small className="ops-payment-warning">Pagamento recusado</small>}</div>
          </Link>
        ))}
      </section>
    </main>
  );
}
