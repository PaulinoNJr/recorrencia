"use client";
import { useState } from "react";
import type { Frequency } from "@/types";
import { suggestedDeliveryDate } from "@/lib/delivery-suggestion";
import { dateLabel } from "@/lib/utils";

const weekdays = [
  { habit: "aos domingos", day: "no domingo" },
  { habit: "às segundas-feiras", day: "na segunda-feira" },
  { habit: "às terças-feiras", day: "na terça-feira" },
  { habit: "às quartas-feiras", day: "na quarta-feira" },
  { habit: "às quintas-feiras", day: "na quinta-feira" },
  { habit: "às sextas-feiras", day: "na sexta-feira" },
  { habit: "aos sábados", day: "no sábado" },
];

export function DeliveryDateSuggestion({ date, frequency, weekday, today, onAccept }: {
  date: string;
  frequency: Frequency;
  weekday: number | null;
  today: string;
  onAccept: (date: string) => void;
}) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const suggestion = suggestedDeliveryDate(date, weekday, today);
  const key = `${date}:${suggestion}`;
  if (!suggestion || weekday === null || dismissed.includes(key)) return null;
  const label = dateLabel(suggestion);
  return (
    <section className="delivery-date-suggestion" aria-label={`Sugestão de entrega · ${frequency}`}>
      <h4>Uma data que combina com sua rotina</h4>
      <p>Você costuma receber {weekdays[weekday].habit}. Deseja receber esta recorrência {frequency.toLocaleLowerCase("pt-BR")} {weekdays[weekday].day}, <time dateTime={suggestion} title={label}>{label}</time>?</p>
      <p className="delivery-date-suggestion-note">A sugestão ajusta apenas a primeira entrega.{frequency === "Mensal" ? " Os próximos ciclos continuam a cada 30 dias." : " Você também pode escolher outra data no campo acima."}</p>
      <div className="delivery-date-suggestion-actions">
        <button type="button" className="btn secondary" onClick={() => onAccept(suggestion)}>Sim, receber em {label}</button>
        <button type="button" className="text-action" onClick={() => setDismissed((current) => [...current, key])}>Manter data atual</button>
      </div>
    </section>
  );
}
