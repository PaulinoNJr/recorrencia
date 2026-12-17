import type { Frequency } from "@/types";
import { addDays, dateLabel } from "./utils";
import { FREQUENCY_DAYS } from "./frequency";
import { validSubscriptionDelivery } from "./delivery-date";

export function upcomingDeliveryDates(frequency: Frequency, start: string, from = start, skipFirst = false) {
  if (!validSubscriptionDelivery(start, start) || !validSubscriptionDelivery(from, from)) return [];
  const days = FREQUENCY_DAYS[frequency];
  const elapsed = (Date.parse(`${from}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / 86400000;
  const first = Math.max(0, Math.ceil(elapsed / days)) + (skipFirst ? 1 : 0);
  return [0, 1, 2].map((index) => addDays(start, (first + index) * days));
}

const weekdays = [
  "Domingo", "Segunda-Feira", "Terça-Feira", "Quarta-Feira",
  "Quinta-Feira", "Sexta-Feira", "Sábado",
];

export function cycleSchedule(frequency: Frequency, date: string) {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  const weekday = weekdays[day];
  if (frequency === "Semanal") {
    const every = day === 0 || day === 6 ? "todo" : "toda";
    return `Você receberá a sua compra ${every} ${weekday}.`;
  }
  if (frequency === "Quinzenal") {
    return `Você receberá a sua primeira compra em ${dateLabel(date)}. E as próximas a cada 2 semanas, sempre no mesmo dia da semana (${weekday}).`;
  }
  return `Você receberá a sua primeira compra em ${dateLabel(date)}.\n\nO próximo ciclo está pré-agendado para ${dateLabel(addDays(date, 30))}.`;
}
