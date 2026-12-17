import { test, expect } from "@playwright/test";
import type { Locator } from "@playwright/test";
import { initialState } from "../data/subscriptions";
import { upcomingDeliveryDates } from "../lib/cycle-schedule";
import type { Frequency } from "../types";

test("previsão respeita intervalos, virada de ano e pulo de uma entrega", () => {
  expect(upcomingDeliveryDates("Semanal", "2026-11-12")).toEqual(["2026-11-12", "2026-11-19", "2026-11-26"]);
  expect(upcomingDeliveryDates("Quinzenal", "2026-11-12")).toEqual(["2026-11-12", "2026-11-26", "2026-12-10"]);
  expect(upcomingDeliveryDates("Mensal", "2026-11-12")).toEqual(["2026-11-12", "2026-12-12", "2027-01-11"]);
  expect(upcomingDeliveryDates("Mensal", "2026-01-31")).toEqual(["2026-01-31", "2026-03-02", "2026-04-01"]);
  expect(upcomingDeliveryDates("Quinzenal", "2026-11-12", "2026-12-01")).toEqual(["2026-12-10", "2026-12-24", "2027-01-07"]);
  expect(upcomingDeliveryDates("Semanal", "2026-11-12", "2026-11-12", true)).toEqual(["2026-11-19", "2026-11-26", "2026-12-03"]);
  expect(upcomingDeliveryDates("Semanal", "")).toEqual([]);
  expect(upcomingDeliveryDates("Mensal", "2026-02-30")).toEqual([]);
});

async function expectDates(container: Locator, frequency: Frequency, dates: string[]) {
  const schedule = container.getByRole("group", { name: `Próximas entregas · ${frequency}`, exact: true });
  await expect(schedule.locator("time")).toHaveCount(3);
  for (const [index, date] of dates.entries()) await expect(schedule.locator("time").nth(index)).toHaveAttribute("datetime", date);
}

test("resumo mostra três entregas por frequência e acompanha a edição da data", async ({ page }, testInfo) => {
  await page.clock.install({ time: new Date("2026-11-01T15:00:00Z") });
  const state = initialState();
  const frequencies: Frequency[] = ["Semanal", "Quinzenal", "Mensal"];
  state.draft = {
    ...state.draft, source: "cart", frequencyPending: [],
    items: ["leite", "papel", "cafe"].map((productId, index) => ({ productId, quantity: 1, frequency: frequencies[index] })),
    cycleDeliveries: Object.fromEntries(frequencies.map((frequency) => [frequency, { date: "2026-11-12", period: "08h às 12h" }])),
  };
  await page.addInitScript((seed) => {
    if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(seed));
  }, state);
  await page.goto("/assinatura/configurar");
  const summary = page.locator(".summary");
  await expectDates(summary, "Semanal", ["2026-11-12", "2026-11-19", "2026-11-26"]);
  await expectDates(summary, "Quinzenal", ["2026-11-12", "2026-11-26", "2026-12-10"]);
  await expectDates(summary, "Mensal", ["2026-11-12", "2026-12-12", "2027-01-11"]);
  await expect(summary).toContainText("Cada frequência terá uma recorrência independente.");
  await expect(summary).toContainText("a cada 30 dias");
  await page.getByRole("button", { name: "Continuar para entrega" }).click();
  await page.getByLabel("Data de entrega · Quinzenal", { exact: true }).fill("2026-11-13");
  await expectDates(summary, "Quinzenal", ["2026-11-13", "2026-11-27", "2026-12-11"]);
  await expectDates(summary, "Semanal", ["2026-11-12", "2026-11-19", "2026-11-26"]);
  await page.getByRole("button", { name: "Continuar para pagamento" }).click();
  await page.getByRole("button", { name: "Revisar compra recorrente" }).click();
  await expect(page).toHaveURL("/assinatura/revisao");
  await page.getByRole("button", { name: "Editar ciclo · Quinzenal", exact: true }).click();
  await page.getByRole("dialog").getByLabel("Data de entrega", { exact: true }).fill("2026-12-01");
  await page.getByRole("button", { name: "Salvar ciclo", exact: true }).click();
  await expectDates(summary, "Quinzenal", ["2026-12-01", "2026-12-15", "2026-12-29"]);
  await page.reload();
  await expectDates(summary, "Quinzenal", ["2026-12-01", "2026-12-15", "2026-12-29"]);
  if (testInfo.project.name === "mobile") await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: `test-results/${testInfo.project.name}-upcoming-deliveries.png`, fullPage: true });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  expect(saved.cart).toEqual(state.cart);
});

test("painel e detalhe exibem previsões somente para recorrências ativas", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-01T15:00:00Z") });
  const state = initialState();
  const base = state.subscriptions[0];
  state.subscriptions = ["Semanal", "Quinzenal", "Mensal"].map((frequency, index) => ({
    ...base, id: `0030${index}`, date: "2026-11-12", items: [{ productId: "leite", quantity: 1, frequency: frequency as Frequency }],
  }));
  state.subscriptions.push({ ...state.subscriptions[0], id: "00303", status: "Pausada" }, { ...state.subscriptions[0], id: "00304", status: "Cancelada" });
  await page.addInitScript((seed) => {
    if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(seed));
  }, state);
  await page.goto("/minhas-assinaturas");
  await expectDates(page.getByRole("article", { name: "Compra recorrente #00301 · Quinzenal", exact: true }), "Quinzenal", ["2026-11-12", "2026-11-26", "2026-12-10"]);
  await expect(page.locator(".upcoming-deliveries")).toHaveCount(3);
  await page.goto("/minhas-assinaturas/00302");
  await expectDates(page.locator(".content-grid"), "Mensal", ["2026-11-12", "2026-12-12", "2027-01-11"]);
  await page.goto("/minhas-assinaturas/00303");
  await expect(page.getByRole("heading", { name: "Próximo ciclo", exact: true })).toBeVisible();
  await expect(page.locator(".upcoming-deliveries")).toHaveCount(0);
  await page.goto("/minhas-assinaturas/00304");
  await expect(page.getByRole("heading", { name: "Próximo ciclo", exact: true })).toBeVisible();
  await expect(page.locator(".upcoming-deliveries")).toHaveCount(0);
});
