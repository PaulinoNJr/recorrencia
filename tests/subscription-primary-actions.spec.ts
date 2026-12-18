import { test, expect } from "@playwright/test";
import { initialState } from "../data/subscriptions";

test("ações principais ficam no topo e configurações específicas nos blocos abaixo", async ({ page }, testInfo) => {
  await page.clock.install({ time: new Date("2026-11-23T15:00:00Z") });
  const seed = initialState();
  seed.subscriptions = [{ ...seed.subscriptions[0], items: [seed.subscriptions[0].items[0]], date: "2026-11-25" }];
  await page.addInitScript((state) => { if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(state)); }, seed);
  await page.goto("/minhas-assinaturas/00124");
  const actions = page.getByRole("navigation", { name: "Ações principais da assinatura", exact: true });
  await expect(actions.getByRole("link", { name: "Editar", exact: true })).toBeVisible();
  await expect(actions.locator("a, button")).toHaveText(["Editar", "Pular próxima", "Pausar", "Cancelar"]);
  const actionsBox = await actions.boundingBox();
  const overviewBox = await page.locator(".detail-overview").boundingBox();
  expect(actionsBox!.y + actionsBox!.height).toBeLessThanOrEqual(overviewBox!.y);
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  for (const name of ["Pular próxima entrega", "Pausar compra recorrente", "Cancelar compra recorrente"]) {
    await actions.getByRole("button", { name, exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Fechar", exact: true }).click();
  }
  await expect(page.getByRole("button", { name: "Alterar entrega", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Alterar pagamento", exact: true })).toBeVisible();
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  expect(after.subscriptions).toEqual(before.subscriptions);
  if (testInfo.project.name === "mobile") await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: `test-results/${testInfo.project.name}-subscription-primary-actions.png`, fullPage: true });
  await actions.getByRole("button", { name: "Pausar compra recorrente", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar pausa", exact: true }).click();
  await expect(actions.getByRole("button", { name: "Reativar compra recorrente", exact: true })).toBeEnabled();
  await expect(actions.getByRole("button", { name: "Pular próxima entrega", exact: true })).toBeDisabled();
  await expect(actions.getByRole("button", { name: "Cancelar compra recorrente", exact: true })).toBeEnabled();
});
