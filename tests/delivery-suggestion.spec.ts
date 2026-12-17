import { test, expect } from "@playwright/test";
import { initialState } from "../data/subscriptions";
import { preferredDeliveryWeekday, suggestedDeliveryDate } from "../lib/delivery-suggestion";

function customerWithSaturdayHistory() {
  const state = initialState();
  state.subscriptions = [{
    ...state.subscriptions[0], items: [{ productId: "leite", quantity: 1, frequency: "Semanal" }],
    history: ["2026-10-31", "2026-11-07", "2026-11-14"].map((date, index) => ({ id: `delivered-${index}`, date, status: "Pedido entregue", amount: 20 })),
  }];
  state.draft = {
    ...state.draft, source: "cart", frequencyPending: [],
    items: [{ productId: "leite", quantity: 2, frequency: "Mensal" }, { productId: "papel", quantity: 1, frequency: "Semanal" }],
    cycleDeliveries: {
      Mensal: { date: "2026-11-26", period: "12h às 18h" },
      Semanal: { date: "2026-11-26", period: "08h às 12h" },
    },
  };
  return state;
}

test("padrão exige entregas reais, repetidas e com maioria no histórico recente", () => {
  const state = customerWithSaturdayHistory();
  expect(preferredDeliveryWeekday(state.subscriptions, "2026-11-19")).toBe(6);
  const subscription = state.subscriptions[0];
  expect(preferredDeliveryWeekday([{ ...subscription, history: [] }], "2026-11-19")).toBeNull();
  const oneDelivery = subscription.history.slice(0, 1);
  expect(preferredDeliveryWeekday([0, 1, 2].map((index) => ({ ...subscription, id: `${index}`, originId: "same-order", history: oneDelivery })), "2026-11-19")).toBeNull();
  const history = [
    ...subscription.history,
    ...["2026-11-02", "2026-11-09", "2026-11-16"].map((date, index) => ({ id: `monday-${index}`, date, status: "Pedido entregue", amount: 20 })),
  ];
  expect(preferredDeliveryWeekday([{ ...subscription, history }], "2026-11-19")).toBeNull();
  expect(preferredDeliveryWeekday([{ ...subscription, history: subscription.history.map((delivery) => ({ ...delivery, status: "Pagamento aprovado" })) }], "2026-11-19")).toBeNull();
  expect(preferredDeliveryWeekday(state.subscriptions, "2026-10-30")).toBeNull();
});

test("sugestão encontra o dia habitual mais próximo sem sugerir datas passadas", () => {
  expect(suggestedDeliveryDate("2026-11-26", 6, "2026-11-19")).toBe("2026-11-28");
  expect(suggestedDeliveryDate("2026-11-29", 6, "2026-11-19")).toBe("2026-11-28");
  expect(suggestedDeliveryDate("2026-11-23", 6, "2026-11-22")).toBe("2026-11-28");
  expect(suggestedDeliveryDate("2026-12-31", 6, "2026-12-30")).toBe("2027-01-02");
  expect(suggestedDeliveryDate("2026-11-28", 6, "2026-11-19")).toBeNull();
  expect(suggestedDeliveryDate("2026-11-26", null, "2026-11-19")).toBeNull();
  expect(suggestedDeliveryDate("", 6, "2026-11-19")).toBeNull();
  expect(suggestedDeliveryDate("2026-11-18", 6, "2026-11-19")).toBeNull();
});

for (const choice of ["accept", "keep", "custom"] as const) {
  test(`sugestão opcional permite ${choice} sem alterar a compra de hoje`, async ({ page }, testInfo) => {
    await page.clock.install({ time: new Date("2026-11-19T15:00:00Z") });
    await page.addInitScript((seed) => {
      if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(seed));
    }, customerWithSaturdayHistory());
    await page.goto("/assinatura/entrega");
    const monthly = page.getByRole("group", { name: "Entrega · Mensal", exact: true });
    const suggestion = monthly.getByRole("region", { name: "Sugestão de entrega · Mensal", exact: true });
    await expect(suggestion).toContainText("Você costuma receber aos sábados.");
    await expect(suggestion).toContainText("recorrência mensal no sábado, 28/11/2026?");
    await expect(suggestion).toContainText("Os próximos ciclos continuam a cada 30 dias.");
    await expect(monthly.getByLabel("Data de entrega · Mensal", { exact: true })).toHaveValue("2026-11-26");
    const original = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
    if (choice === "accept") {
      if (testInfo.project.name === "mobile") await page.setViewportSize({ width: 320, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
      await page.screenshot({ path: `test-results/${testInfo.project.name}-delivery-suggestion.png`, fullPage: true });
      await suggestion.getByRole("button", { name: "Sim, receber em 28/11/2026", exact: true }).click();
      await expect(suggestion).toHaveCount(0);
      await expect(monthly.getByLabel("Data de entrega · Mensal", { exact: true })).toHaveValue("2026-11-28");
      await expect(page.locator(".summary").getByRole("group", { name: "Próximas entregas · Mensal", exact: true }).locator("time").first()).toHaveAttribute("datetime", "2026-11-28");
    } else if (choice === "keep") {
      await suggestion.getByRole("button", { name: "Manter data atual", exact: true }).click();
      await expect(suggestion).toHaveCount(0);
      await expect(monthly.getByLabel("Data de entrega · Mensal", { exact: true })).toHaveValue("2026-11-26");
    } else {
      await monthly.getByLabel("Data de entrega · Mensal", { exact: true }).fill("2026-11-30");
      await expect(monthly.getByLabel("Data de entrega · Mensal", { exact: true })).toHaveValue("2026-11-30");
    }
    await expect(page.getByLabel("Data de entrega · Semanal", { exact: true })).toHaveValue("2026-11-26");
    await page.getByRole("button", { name: "Continuar para pagamento", exact: true }).click();
    await expect(page).toHaveURL("/assinatura/pagamento");
    await page.reload();
    await expect(page.getByRole("heading", { name: "Pagamento da compra recorrente", exact: true })).toBeVisible();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
    expect(saved.cart).toEqual(original.cart);
    expect(saved.purchase).toEqual(original.purchase);
    expect(saved.subscriptions).toEqual(original.subscriptions);
    expect(saved.draft.cycleDeliveries.Mensal).toEqual({ date: choice === "accept" ? "2026-11-28" : choice === "keep" ? "2026-11-26" : "2026-11-30", period: "12h às 18h" });
  });
}

test("cliente sem histórico não recebe sugestão de hábito", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-19T15:00:00Z") });
  const seed = customerWithSaturdayHistory();
  seed.subscriptions[0].history = [];
  await page.addInitScript((state) => localStorage.setItem("covabra-prototype-v1", JSON.stringify(state)), seed);
  await page.goto("/assinatura/entrega");
  await expect(page.getByLabel("Data de entrega · Mensal", { exact: true })).toHaveValue("2026-11-26");
  await expect(page.locator(".delivery-date-suggestion")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Continuar para pagamento", exact: true })).toBeEnabled();
});

test("sugestão na revisão só altera a recorrência ao salvar o ciclo", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-19T15:00:00Z") });
  await page.addInitScript((seed) => {
    if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(seed));
  }, customerWithSaturdayHistory());
  await page.goto("/assinatura/revisao");
  await page.getByRole("button", { name: "Editar ciclo · Mensal", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Sim, receber em 28/11/2026", exact: true }).click();
  await expect(dialog.getByLabel("Data de entrega", { exact: true })).toHaveValue("2026-11-28");
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  const originalDate = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!).draft.cycleDeliveries.Mensal.date);
  expect(originalDate).toBe("2026-11-26");
  await page.getByRole("button", { name: "Editar ciclo · Mensal", exact: true }).click();
  await dialog.getByRole("button", { name: "Sim, receber em 28/11/2026", exact: true }).click();
  await dialog.getByRole("button", { name: "Salvar ciclo", exact: true }).click();
  await expect(page.locator(".summary").getByRole("group", { name: "Próximas entregas · Mensal", exact: true }).locator("time").first()).toHaveAttribute("datetime", "2026-11-28");
});
