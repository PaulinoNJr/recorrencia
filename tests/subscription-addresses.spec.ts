import { test, expect } from "@playwright/test";
import { initialState } from "../data/subscriptions";

function seedState() {
  const state = initialState();
  state.subscriptions = [{ ...state.subscriptions[0], name: "Casa · Café da manhã", addressId: "casa", date: "2026-11-25", items: [{ productId: "leite", quantity: 2, frequency: "Semanal" }] }];
  state.draft = { ...state.draft, name: "Reposição semanal", items: [{ productId: "leite", quantity: 1, frequency: "Semanal" }], frequencyPending: [], date: "2026-11-25", addressId: "casa" };
  return state;
}

test("nomes e endereços identificam recorrências separadas e criar outra preserva a original", async ({ page }, testInfo) => {
  await page.clock.install({ time: new Date("2026-11-23T15:00:00Z") });
  await page.addInitScript((state) => { if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(state)); }, seedState());
  await page.goto("/assinatura/entrega");
  await expect(page.getByText("Esta recorrência tem um único endereço padrão.", { exact: false })).toBeVisible();
  const name = page.getByLabel("Nome da compra recorrente", { exact: true });
  await expect(name).toHaveValue("Reposição semanal");
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  await page.getByRole("button", { name: /Trabalho Av\. Rebouças/ }).click();
  await expect(page.locator(".choice-grid .chosen").first()).toContainText("Trabalho");
  await expect(name).toHaveValue("Reposição semanal");
  await name.fill("Trabalho · Reposição de leite");
  await page.reload();
  await expect(name).toHaveValue("Trabalho · Reposição de leite");
  await expect(page.locator(".choice-grid .chosen").first()).toContainText("Trabalho");
  await page.getByRole("button", { name: "Continuar para pagamento", exact: true }).click();
  await page.getByRole("button", { name: "Revisar compra recorrente", exact: true }).click();
  await expect(name).toHaveValue("Trabalho · Reposição de leite");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Confirmar compra recorrente", exact: true }).click();
  await expect(page).toHaveURL("/assinatura/sucesso");
  await page.goto("/minhas-assinaturas");
  const home = page.getByRole("article", { name: /Compra recorrente #00124/ });
  const office = page.getByRole("article", { name: /Compra recorrente #00127/ });
  await expect(home.getByRole("heading", { name: "Casa · Café da manhã", exact: true })).toBeVisible();
  await expect(office.getByRole("heading", { name: "Trabalho · Reposição de leite", exact: true })).toBeVisible();
  await expect(home.getByRole("region", { name: "Endereço da recorrência", exact: true })).toContainText("Endereço padrão · Casa");
  await expect(home.getByRole("region", { name: "Endereço da recorrência", exact: true })).toContainText("Rua das Flores, 123");
  await expect(office.getByRole("region", { name: "Endereço da recorrência", exact: true })).toContainText("Endereço padrão · Trabalho");
  await expect(office.getByRole("region", { name: "Endereço da recorrência", exact: true })).toContainText("Av. Rebouças, 450");
  await expect(page.locator(".delivery-consolidation-card")).toHaveCount(0);
  if (testInfo.project.name === "mobile") await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: `test-results/${testInfo.project.name}-recorrencias-por-endereco.png`, fullPage: true });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  expect(saved.subscriptions).toHaveLength(2);
  expect(saved.subscriptions.find((item: { id: string }) => item.id === "00124")).toEqual(before.subscriptions[0]);
  expect(saved.subscriptions.find((item: { id: string }) => item.id === "00127")).toMatchObject({ name: "Trabalho · Reposição de leite", addressId: "trabalho" });
  expect(saved.cart).toEqual(before.cart);
  expect(saved.purchase).toEqual(before.purchase);
});

test("endereço excepcional da próxima entrega é distinguido do endereço padrão", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-23T15:00:00Z") });
  const seed = seedState();
  seed.deliveryAdjustments = [{ subscriptionId: "00124", frequency: "Semanal", scheduledDate: "2026-11-25", addressId: "trabalho" }];
  await page.addInitScript((state) => { if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(state)); }, seed);
  await page.goto("/minhas-assinaturas");
  const card = page.getByRole("article", { name: /Compra recorrente #00124/ });
  const address = card.getByRole("region", { name: "Endereço da recorrência", exact: true });
  await expect(address.getByRole("heading")).toHaveText("Endereço padrão · Casa");
  await expect(address.locator(".subscription-address-exception")).toHaveText("Somente na próxima entrega: Trabalho · Av. Rebouças, 450 · Centro");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  expect(saved.subscriptions[0].addressId).toBe("casa");
  expect(saved.deliveryAdjustments[0].addressId).toBe("trabalho");
});
