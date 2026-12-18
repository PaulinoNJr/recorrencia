import { test, expect } from "@playwright/test";
import { initialState } from "../data/subscriptions";
import { addDeliveryRecommendation, changeDelivery, deliveryReviewHref, reviewDelivery } from "../lib/pre-delivery";
import { consolidationOffers, planRecurringDeliveries } from "../lib/recurring-deliveries";
import { projectRecurringCosts } from "../lib/recurring-finance";

const today = "2026-11-23";
const identity = { subscriptionId: "00301", frequency: "Semanal" as const, scheduledDate: "2026-11-25" };
function seedState() {
  const state = initialState();
  state.subscriptions = [{ ...state.subscriptions[0], id: identity.subscriptionId, name: "Essenciais da semana", date: identity.scheduledDate, items: [{ productId: "leite", quantity: 2, frequency: "Semanal" }, { productId: "feijao", quantity: 1, frequency: "Semanal" }] }];
  return state;
}

test("sugestão somente nesta entrega preserva base e ciclos seguintes e recalcula frete reunido", () => {
  const state = seedState();
  state.subscriptions[0].items[0].quantity = 48;
  state.subscriptions.push({ ...state.subscriptions[0], id: "00302", items: [{ productId: "papel", quantity: 1, frequency: "Mensal" }] });
  const offer = consolidationOffers(state.subscriptions, today)[0];
  state.deliveryConsolidations = [{ id: offer.id, addressId: offer.addressId, date: offer.date, period: offer.period, members: offer.members.map((member) => ({ subscriptionId: member.subscriptionId, frequency: member.frequency, originalDate: member.scheduledDate, originalPeriod: member.originalPeriod })) }];
  const before = structuredClone(state);
  const planned = (value: typeof state) => planRecurringDeliveries(value.subscriptions, today, undefined, undefined, value.deliveryConsolidations, value.deliveryAdjustments);
  expect(planned(state).filter((entry) => entry.consolidationId).reduce((sum, entry) => sum + entry.freightCents, 0)).toBe(990);
  const next = addDeliveryRecommendation(state, identity, "pao", "delivery", today);
  expect(planned(next).filter((entry) => entry.consolidationId).reduce((sum, entry) => sum + entry.freightCents, 0)).toBe(0);
  expect(planned(next).find((entry) => entry.subscriptionId === identity.subscriptionId && entry.scheduledDate === "2026-12-02")?.items.some((item) => item.productId === "pao")).toBe(false);
  expect(next.subscriptions).toEqual(before.subscriptions);
  expect({ ...next, deliveryAdjustments: before.deliveryAdjustments }).toEqual(before);
  expect(state).toEqual(before);
  expect(addDeliveryRecommendation(next, identity, "pao", "delivery", today)).toBe(next);
  const recurring = addDeliveryRecommendation(state, identity, "pao", "subscription", today);
  expect(reviewDelivery(recurring, identity.subscriptionId, today, identity.frequency, identity.scheduledDate)?.items.filter((item) => item.productId === "pao")).toHaveLength(1);
  expect(planned(recurring).find((entry) => entry.subscriptionId === identity.subscriptionId && entry.scheduledDate === "2026-12-02")?.items.find((item) => item.productId === "pao")).toMatchObject({ quantity: 1, frequency: "Semanal" });
});

test("promover produto à recorrência não duplica e preserva ajustes dos próximos ciclos", () => {
  let state = seedState();
  state.subscriptions.push({ ...state.subscriptions[0], id: "00302", items: [{ productId: "papel", quantity: 1, frequency: "Mensal" }] });
  state = changeDelivery(state, identity, { date: "2026-11-27", addressId: "trabalho", paymentId: "visa", items: [...state.subscriptions[0].items, { productId: "pao", quantity: 3, frequency: "Semanal" }] }, today);
  state = changeDelivery(state, { ...identity, scheduledDate: "2026-12-02" }, { items: [{ productId: "feijao", quantity: 7, frequency: "Semanal" }], paymentId: "visa" }, today);
  state = changeDelivery(state, { ...identity, scheduledDate: "2026-12-09" }, { skipped: true }, today);
  const before = structuredClone(state);
  const once = projectRecurringCosts(state.subscriptions, today, state.deliveryConsolidations, state.deliveryAdjustments);
  const next = addDeliveryRecommendation(state, identity, "pao", "subscription", today);
  expect(next.subscriptions[0].items.filter((item) => item.productId === "pao")).toEqual([{ productId: "pao", quantity: 3, frequency: "Semanal" }]);
  expect(next.subscriptions[0].events[0]).toContain("nesta entrega e nos próximos ciclos");
  const current = reviewDelivery(next, identity.subscriptionId, today, identity.frequency, identity.scheduledDate)!;
  expect(current.items.filter((item) => item.productId === "pao")).toHaveLength(1);
  expect(current).toMatchObject({ date: "2026-11-27", addressId: "trabalho", paymentId: "visa" });
  const future = reviewDelivery(next, identity.subscriptionId, today, identity.frequency, "2026-12-02")!;
  expect(future.items).toEqual([{ productId: "feijao", quantity: 7, frequency: "Semanal", skipOnce: false }, { productId: "pao", quantity: 3, frequency: "Semanal", skipOnce: false }]);
  expect(future.paymentId).toBe("visa");
  expect(next.deliveryAdjustments?.find((entry) => entry.scheduledDate === "2026-12-09")?.skipped).toBe(true);
  expect(next.subscriptions[1]).toEqual(before.subscriptions[1]);
  expect({ ...next.subscriptions[0], items: before.subscriptions[0].items, events: before.subscriptions[0].events }).toEqual(before.subscriptions[0]);
  for (const key of ["cart", "draft", "purchase", "addresses", "payments", "deliveryConsolidations"] as const) expect(next[key]).toEqual(before[key]);
  expect(state).toEqual(before);
  expect(addDeliveryRecommendation(next, identity, "pao", "subscription", today)).toBe(next);
  const finance = projectRecurringCosts(next.subscriptions, today, next.deliveryConsolidations, next.deliveryAdjustments);
  expect(finance.upcomingCharges.find((entry) => entry.date === "2026-12-02")!.totalCents).toBeGreaterThan(once.upcomingCharges.find((entry) => entry.date === "2026-12-02")!.totalCents);
});

test("recomendações recusam produto indisponível, aviso vencido e entrega pulada ou pausada", () => {
  const state = seedState();
  for (const productId of ["cafe", "abacaxi", "substituto", "inexistente"]) {
    expect(addDeliveryRecommendation(state, identity, productId, "subscription", today)).toBe(state);
  }
  expect(addDeliveryRecommendation(state, { ...identity, scheduledDate: "2026-11-18" }, "pao", "subscription", today)).toBe(state);
  const skipped = changeDelivery(state, identity, { skipped: true }, today);
  expect(addDeliveryRecommendation(skipped, identity, "pao", "subscription", today)).toBe(skipped);
  const paused = structuredClone(state);
  paused.subscriptions[0].status = "Pausada";
  expect(addDeliveryRecommendation(paused, identity, "pao", "subscription", today)).toBe(paused);
});

test("pré-entrega distingue inclusão pontual e recorrente com confirmação e persistência", async ({ page }, testInfo) => {
  await page.clock.install({ time: new Date("2026-11-23T15:00:00Z") });
  await page.addInitScript((state) => { if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(state)); }, seedState());
  await page.goto("/loja");
  await page.getByRole("complementary", { name: "Aviso de próxima entrega" }).getByRole("link", { name: "Abrir central pré-entrega" }).click();
  const recommendations = page.getByRole("region", { name: "Sugestões para sua entrega", exact: true });
  const bread = recommendations.getByRole("article", { name: "Sugestão: Pão de forma Pullman", exact: true });
  await expect(bread).toBeVisible();
  await expect(recommendations.getByRole("article")).toHaveCount(3);
  await expect(recommendations).not.toContainText("Café torrado");
  await expect(recommendations).not.toContainText("Abacaxi");
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  await bread.getByRole("button", { name: "Somente nesta entrega", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("O produto não será adicionado aos próximos ciclos");
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!))).toEqual(before);
  await bread.getByRole("button", { name: "Somente nesta entrega", exact: true }).click();
  await dialog.getByRole("button", { name: "Confirmar somente nesta entrega", exact: true }).click();
  await expect(page.locator(".toast")).toContainText("somente nesta entrega");
  await expect(bread.getByRole("button", { name: "Somente nesta entrega", exact: true })).toBeDisabled();
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  expect(saved.subscriptions).toEqual(before.subscriptions);
  expect(saved.deliveryAdjustments[0].items.filter((item: { productId: string }) => item.productId === "pao")).toHaveLength(1);
  await page.reload();
  await bread.getByRole("button", { name: "Adicionar à recorrência", exact: true }).click();
  await expect(dialog).toContainText("nesta entrega e nos próximos ciclos");
  await expect(dialog).toContainText("sem duplicar");
  if (testInfo.project.name === "mobile") await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: `test-results/${testInfo.project.name}-recommendation-scope.png` });
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  expect(saved.subscriptions).toEqual(before.subscriptions);
  await bread.getByRole("button", { name: "Adicionar à recorrência", exact: true }).click();
  await dialog.getByRole("button", { name: "Confirmar na recorrência", exact: true }).click();
  await expect(page.locator(".toast")).toContainText("nesta entrega e nos próximos ciclos");
  await page.reload();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  expect(saved.subscriptions[0].items.filter((item: { productId: string }) => item.productId === "pao")).toEqual([{ productId: "pao", quantity: 1, frequency: "Semanal" }]);
  expect(saved.subscriptions[0].events[0]).toContain("Pão de forma Pullman adicionado à recorrência");
  expect(saved.cart).toEqual(before.cart);
  expect(saved.draft).toEqual(before.draft);
  expect(saved.purchase).toEqual(before.purchase);
  const summary = page.getByRole("complementary", { name: "Resumo desta entrega", exact: true });
  await expect(summary).toContainText("R$ 38,36");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await recommendations.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/${testInfo.project.name}-pre-delivery-recommendations.png`, fullPage: true });
  await page.goto(deliveryReviewHref({ ...identity, scheduledDate: "2026-12-02" }));
  await expect(page.getByRole("article", { name: "Pão de forma Pullman", exact: true })).toBeVisible();
  await expect(summary).toContainText("R$ 38,36");
});
