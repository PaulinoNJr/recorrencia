import type { Frequency, SubscriptionItem } from "@/types";
import { upcomingDeliveryDates } from "@/lib/cycle-schedule";
import { dateLabel } from "@/lib/utils";

export function UpcomingDeliveries({ cycles, from, datesByFrequency }: {
  cycles: { frequency: Frequency; date: string; items: SubscriptionItem[] }[];
  from?: string;
  datesByFrequency?: Partial<Record<Frequency, string[]>>;
}) {
  const schedules = cycles.map((cycle) => {
    const items = cycle.items.filter((item) => item.quantity > 0);
    return {
      frequency: cycle.frequency,
      dates: datesByFrequency ? datesByFrequency[cycle.frequency] ?? [] : items.length ? upcomingDeliveryDates(cycle.frequency, cycle.date, from, items.every((item) => item.skipOnce)) : [],
    };
  }).filter((schedule) => schedule.dates.length);
  if (!schedules.length) return null;
  return (
    <div className="upcoming-deliveries" aria-label="Próximas entregas">
      <p className="upcoming-deliveries-title">Próximas entregas</p>
      {schedules.map(({ frequency, dates }) => (
        <div className="upcoming-delivery-schedule" role="group" aria-label={`Próximas entregas · ${frequency}`} key={frequency}>
          <strong>{frequency}{frequency === "Mensal" && <small> · a cada 30 dias</small>}</strong>
          <ol aria-label="Datas previstas">
            {dates.map((date) => (
              <li key={date}><time dateTime={date} title={dateLabel(date)}>{dates[0].slice(0, 4) === dates[dates.length - 1].slice(0, 4) ? dateLabel(date).slice(0, 5) : dateLabel(date)}</time></li>
            ))}
          </ol>
        </div>
      ))}
      {schedules.length > 1 && <p className="upcoming-deliveries-note">Cada frequência terá uma recorrência independente.</p>}
      <p className="upcoming-deliveries-note">Datas previstas, sujeitas a alterações.</p>
    </div>
  );
}
