import { test, expect } from "@playwright/test";
import type { DeliveryConsolidation, Subscription } from "../types";
import { initialState } from "../data/subscriptions";
import { consolidationOffers, planRecurringDeliveries, recurringFreightCents } from "../lib/recurring-deliveries";
import { projectRecurringCosts } from "../lib/recurring-finance";

function subscriptions(large = false): Subscription[] {
  const base = initialState().subscriptions[0];
  return [
    { ...base, id: "00301", name: "Compra de quarta", date: "2026-11-25", period: "08h às 12h", history: [], items: [{ productId: "leite", quantity: large ? 30 : 2, frequency: "Semanal" }] },
    { ...base, id: "00302", name: "Compra de sábado", date: "2026-11-28", period: "12h às 18h", history: [], items: [{ productId: "leite", quantity: large ? 25 : 1, frequency: "Mensal" }] },
  ];
}

function consolidate(subs: Subscription[], today = "2026-11-24"): DeliveryConsolidation {
  const offer = consolidationOffers(subs, today)[0];
  return { id: offer.id, addressId: offer.addressId, date: offer.date, period: offer.period,
    members: offer.members.map((member) => ({ subscriptionId: member.subscriptionId, frequency: member.frequency, originalDate: member.scheduledDate, originalPeriod: member.originalPeriod })),
  };
}

test("somente entregas próximas no mesmo endereço podem ser reunidas", () => {
  const subs = subscriptions();
  const before = JSON.stringify(subs);
  const offer = consolidationOffers(subs, "2026-11-24")[0];
  expect(offer).toMatchObject({ date: "2026-11-28", period: "12h às 18h", productsCents: 1647, previousFreightCents: 1980, freightCents: 990, missingForFreeCents: 28253 });
  expect(consolidationOffers([subs[0], { ...subs[1], addressId: "trabalho" }], "2026-11-24")).toEqual([]);
  expect(consolidationOffers([subs[0], { ...subs[1], date: "2026-11-29" }], "2026-11-24")).toEqual([]);
  for (const status of ["Pausada", "Cancelada"] as const) expect(consolidationOffers([subs[0], { ...subs[1], status }], "2026-11-24")).toEqual([]);
  expect(consolidationOffers([{ ...subs[0], items: subs[0].items.map((item) => ({ ...item, skipOnce: true })) }, subs[1]], "2026-11-24")).toEqual([]);
  expect(JSON.stringify(subs)).toBe(before);
});

test("aceite move só uma ocorrência, compartilha um frete e preserva as frequências seguintes", () => {
  const subs = subscriptions();
  const before = JSON.stringify(subs);
  const group = consolidate(subs);
  const deliveries = planRecurringDeliveries(subs, "2026-11-24", undefined, undefined, [group]);
  const combined = deliveries.filter((delivery) => delivery.consolidationId);
  expect(combined.map((delivery) => [delivery.date, delivery.period])).toEqual([["2026-11-28", "12h às 18h"], ["2026-11-28", "12h às 18h"]]);
  expect(combined.map((delivery) => delivery.freightCents)).toEqual([660, 330]);
  expect(combined.reduce((sum, delivery) => sum + delivery.freightCents, 0)).toBe(990);
  expect(deliveries.filter((delivery) => delivery.subscriptionId === "00301").slice(0, 3).map((delivery) => delivery.date)).toEqual(["2026-11-28", "2026-12-02", "2026-12-09"]);
  expect(deliveries.filter((delivery) => delivery.subscriptionId === "00302").slice(0, 3).map((delivery) => delivery.date)).toEqual(["2026-11-28", "2026-12-28", "2027-01-27"]);
  expect(consolidationOffers(subs, "2026-11-24", [group])).toEqual([]);
  expect(JSON.stringify(subs)).toBe(before);
  const finance = projectRecurringCosts(subs, "2026-11-24", [group]);
  expect(finance.months[0]).toMatchObject({ count: 1, productsCents: 1647, freightCents: 990, totalCents: 2637 });
  expect(finance.rows.reduce((sum, row) => sum + row.months[0].freightCents, 0)).toBe(990);
  expect(planRecurringDeliveries(subs, "2026-11-26", undefined, undefined, [group])[0].date).toBe("2026-11-28");
  expect(planRecurringDeliveries(subs, "2026-11-24")[0].date).toBe("2026-11-25");
});

test("frete grátis usa o total reunido e é recalculado ao alterar os produtos", () => {
  expect(recurringFreightCents(29899)).toBe(990);
  expect(recurringFreightCents(29900)).toBe(0);
  const subs = subscriptions(true);
  const group = consolidate(subs);
  expect(consolidationOffers(subs, "2026-11-24")[0]).toMatchObject({ productsCents: 30195, previousFreightCents: 1980, freightCents: 0, missingForFreeCents: 0 });
  const combined = planRecurringDeliveries(subs, "2026-11-24", undefined, undefined, [group]).filter((delivery) => delivery.consolidationId);
  expect(combined.reduce((sum, delivery) => sum + delivery.freightCents, 0)).toBe(0);
  const changed = [subs[0], { ...subs[1], items: [{ ...subs[1].items[0], quantity: 5 }] }];
  const recalculated = planRecurringDeliveries(changed, "2026-11-24", undefined, undefined, [group]).filter((delivery) => delivery.consolidationId);
  expect(recalculated.reduce((sum, delivery) => sum + delivery.freightCents, 0)).toBe(990);
  const invalid = [subs[0], { ...subs[1], addressId: "trabalho" }];
  const remaining = planRecurringDeliveries(invalid, "2026-11-24", undefined, undefined, [group]);
  expect(remaining.find((delivery) => delivery.subscriptionId === "00301")).toMatchObject({ date: "2026-11-28", freightCents: 990, sharedFreight: false });
  expect(remaining.find((delivery) => delivery.subscriptionId === "00302")?.consolidationId).toBeUndefined();
  const relocated = subs.map((subscription) => ({ ...subscription, addressId: "trabalho" }));
  expect(consolidationOffers(relocated, "2026-11-24", [group])[0].id).not.toBe(group.id);
});

test("cancelar ou pausar um participante preserva a entrega adiada dos demais", () => {
  const subs = subscriptions(true);
  const group = consolidate(subs);
  for (const status of ["Cancelada", "Pausada"] as const) {
    const changed = [subs[0], { ...subs[1], status }];
    const remaining = planRecurringDeliveries(changed, "2026-11-26", undefined, undefined, [group]);
    expect(remaining[0]).toMatchObject({ subscriptionId: "00301", date: "2026-11-28", freightCents: 990, sharedFreight: false });
    expect(remaining.filter((delivery) => delivery.subscriptionId === "00301").slice(0, 3).map((delivery) => delivery.date)).toEqual(["2026-11-28", "2026-12-02", "2026-12-09"]);
    expect(projectRecurringCosts(changed, "2026-11-26", [group]).rows[0].nextDate).toBe("2026-11-28");
  }
});

test("financeiro usa o novo mês ao reunir entregas na virada do mês", () => {
  const subs = subscriptions().map((subscription, index) => ({ ...subscription, date: index ? "2026-12-02" : "2026-11-30" }));
  const group = consolidate(subs);
  const result = projectRecurringCosts(subs, "2026-11-24", [group]);
  expect(result.months[0].count).toBe(0);
  const combined = result.charges.filter((charge) => charge.consolidationId);
  expect(combined.map((charge) => charge.date)).toEqual(["2026-12-02", "2026-12-02"]);
  expect(combined.reduce((sum, charge) => sum + charge.freightCents, 0)).toBe(990);
});

for (const large of [false, true]) {
  test(`reunir entregas é opcional e atualiza painel e Financeiro${large ? " com frete grátis" : ""}`, async ({ page }, testInfo) => {
    await page.clock.install({ time: new Date("2026-11-24T15:00:00Z") });
    const seed = initialState();
    seed.subscriptions = subscriptions(large);
    await page.addInitScript((state) => {
      if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(state));
    }, seed);
    await page.goto("/minhas-assinaturas");
    const offer = page.getByRole("article", { name: "Sugestão de entregas juntas · Casa", exact: true });
    await expect(offer).toContainText("Você tem entregas quarta-feira e sábado. Deseja receber tudo junto?");
    await expect(offer).toContainText("R$ 19,80");
    if (large) await expect(offer).toContainText("Frete grátis atingido");
    else await expect(offer).toContainText("Faltam R$ 282,53");
    const original = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
    await offer.getByRole("button", { name: "Manter entregas separadas", exact: true }).click();
    await expect(offer).toHaveCount(0);
    let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
    expect(saved.deliveryConsolidations).toBeUndefined();
    expect(saved.subscriptions).toEqual(original.subscriptions);
    await page.reload();
    if (testInfo.project.name === "mobile") await page.setViewportSize({ width: 320, height: 844 });
    await expect(offer).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({ path: `test-results/${testInfo.project.name}-consolidation-${large ? "free" : "paid"}.png`, fullPage: true });
    await offer.getByRole("button", { name: "Receber tudo junto em 28/11/2026", exact: true }).click();
    await expect(page.getByRole("article", { name: "Entregas reunidas · Casa", exact: true })).toBeVisible();
    const weekly = page.getByRole("article", { name: "Compra recorrente #00301 · Semanal", exact: true });
    await expect(weekly.getByRole("group", { name: "Próximas entregas · Semanal", exact: true }).locator("time")).toHaveText(["28/11", "02/12", "09/12"]);
    saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
    expect(saved.cart).toEqual(original.cart);
    expect(saved.purchase).toEqual(original.purchase);
    expect(saved.subscriptions).toEqual(original.subscriptions);
    expect(saved.deliveryConsolidations).toHaveLength(1);
    await page.reload();
    await expect(page.getByRole("article", { name: "Entregas reunidas · Casa", exact: true })).toBeVisible();
    await page.goto("/minhas-assinaturas/00301");
    await expect(page.locator(".detail-overview")).toContainText("28/11/2026");
    await expect(page.locator(".consolidation-shared-note").last()).toContainText("12h às 18h");
    await page.goto("/minhas-assinaturas/financeiro");
    const november = page.getByRole("article", { name: "Estimativa de Novembro de 2026", exact: true });
    await expect(november).toContainText("1 entrega prevista");
    await expect(november.locator(".finance-month-values")).toContainText(large ? "R$ 0,00" : "R$ 9,90");
    await page.goto("/minhas-assinaturas");
    await page.getByRole("button", { name: "Desfazer agrupamento", exact: true }).click();
    await expect(page.getByRole("article", { name: "Entregas reunidas · Casa", exact: true })).toHaveCount(0);
    await expect(weekly.getByRole("group", { name: "Próximas entregas · Semanal", exact: true }).locator("time")).toHaveText(["25/11", "02/12", "09/12"]);
    saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
    expect(saved.deliveryConsolidations).toEqual([]);
    expect(saved.cart).toEqual(original.cart);
    expect(saved.purchase).toEqual(original.purchase);
  });
}

test("painel mantém a entrega restante e evita desfazer para uma data passada", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-26T15:00:00Z") });
  const seed = initialState();
  const subs = subscriptions(true);
  seed.deliveryConsolidations = [consolidate(subs)];
  seed.subscriptions = [subs[0], { ...subs[1], status: "Cancelada" }];
  await page.addInitScript((state) => {
    if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(state));
  }, seed);
  await page.goto("/minhas-assinaturas");
  const group = page.getByRole("article", { name: "Entrega ajustada · Casa", exact: true });
  await expect(group).toContainText("28/11/2026");
  await expect(group).toContainText("R$ 9,90");
  await expect(group).toContainText("Uma data original já passou");
  await expect(group.getByRole("button", { name: "Desfazer agrupamento", exact: true })).toBeDisabled();
  await expect(page.getByRole("article", { name: "Compra recorrente #00301 · Semanal", exact: true }).getByRole("group", { name: "Próximas entregas · Semanal", exact: true }).locator("time")).toHaveText(["28/11", "02/12", "09/12"]);
});
