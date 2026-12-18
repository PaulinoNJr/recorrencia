import { test, expect } from "@playwright/test";
import { initialState } from "../data/subscriptions";

function seedState() {
  const seed = initialState();
  seed.subscriptions = seed.subscriptions.slice(0, 2).map((sub) => ({ ...sub, items: [sub.items[0]], cycleDeliveries: undefined }));
  return seed;
}

test("ativa, pausada e cancelada preservam dados e permitem reativacao com nova entrega", async ({ page }, testInfo) => {
  await page.clock.install({ time: new Date("2026-11-17T15:00:00Z") });
  await page.addInitScript((state) => {
    if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(state));
  }, seedState());
  await page.goto("/minhas-assinaturas/00124");
  await expect(page.getByText("Ativa", { exact: true })).toBeVisible();
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  const original = before.subscriptions.find((sub: { id: string }) => sub.id === "00124");
  await page.getByRole("button", { name: "Pausar compra recorrente", exact: true }).click();
  await page.getByRole("button", { name: "15 dias", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar pausa" }).click();
  await page.reload();
  await expect(page.getByText("Pausada", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Reativar compra recorrente", exact: true }).click();
  await expect(page.getByText("Ativa", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Cancelar compra recorrente", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("reativar quando quiser");
  await page.getByRole("button", { name: "Confirmar cancelamento" }).click();
  await page.reload();
  await expect(page.getByText("Cancelada", { exact: true })).toBeVisible();
  await expect(page.getByText("Sem entregas agendadas", { exact: true })).toBeVisible();
  await page.goto("/minhas-assinaturas");
  await page.getByRole("tab", { name: /Canceladas/ }).click();
  const card = page.getByRole("article", { name: /Compra recorrente #00124/ });
  await expect(card).toContainText("Sem entregas");
  await card.getByRole("link", { name: "Ver detalhes" }).click();
  await page.getByRole("button", { name: "Reativar compra recorrente" }).click();
  const dialog = page.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: "Confirmar reativação" });
  await expect(dialog.getByLabel("Data de entrega", { exact: true })).toHaveValue("2026-11-24");
  await dialog.getByLabel("Data de entrega", { exact: true }).fill("2000-01-01");
  await expect(confirm).toBeDisabled();
  await dialog.getByRole("button", { name: "Manter cancelada" }).click();
  await expect(page.getByText("Cancelada", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Reativar compra recorrente" }).click();
  await dialog.getByLabel("Data de entrega", { exact: true }).fill("2026-11-20");
  await dialog.getByRole("button", { name: /Tarde/ }).click();
  await page.screenshot({ path: `test-results/${testInfo.project.name}-reactivate-canceled.png` });
  await confirm.click();
  await page.reload();
  await expect(page.getByText("Ativa", { exact: true })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  const active = saved.subscriptions.find((sub: { id: string }) => sub.id === "00124");
  expect(active).toMatchObject({ status: "Ativa", date: "2026-11-20", period: "12h às 18h" });
  expect(active.pausedUntil).toBeUndefined();
  expect(active.items).toEqual(original.items);
  expect(active.history).toEqual(original.history);
  expect(active.events.join(" ")).toContain("cancelada");
  expect(active.events.join(" ")).toContain("reativada");
  expect(saved.cart).toEqual(before.cart);
  expect(saved.subscriptions.find((sub: { id: string }) => sub.id === "00125")).toEqual(before.subscriptions.find((sub: { id: string }) => sub.id === "00125"));
});

test("falha de pagamento e um aviso e corrigir cartao nao muda o estado de pausa", async ({ page }) => {
  await page.addInitScript((state) => {
    if (!localStorage.getItem("covabra-prototype-v1")) {
      const legacy = { ...state, subscriptions: state.subscriptions.map((sub) => sub.id === "00124" ? { ...sub, status: "Pagamento recusado", paymentStatus: undefined } : { ...sub, paymentStatus: "Recusado" }) };
      localStorage.setItem("covabra-prototype-v1", JSON.stringify(legacy));
    }
  }, seedState());
  await page.goto("/minhas-assinaturas");
  await page.getByRole("tab", { name: /Ativas/ }).click();
  const card = page.getByRole("article", { name: /Compra recorrente #00124/ });
  await expect(card.getByText("Ativa", { exact: true })).toBeVisible();
  await expect(card).toContainText("Atualize o cartão");
  await card.getByRole("link", { name: "Ver detalhes" }).click();
  await page.getByRole("button", { name: "Atualizar cartão" }).click();
  await page.getByRole("button", { name: "Salvar pagamento" }).click();
  await expect(page.getByText("Ativa", { exact: true })).toBeVisible();
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  expect(saved.subscriptions.find((sub: { id: string }) => sub.id === "00124").paymentStatus).toBeUndefined();
  await page.goto("/minhas-assinaturas/00125");
  await page.getByRole("button", { name: "Atualizar cartão" }).click();
  await page.getByRole("button", { name: "Salvar pagamento" }).click();
  await expect(page.getByText("Pausada", { exact: true })).toBeVisible();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  expect(saved.subscriptions.find((sub: { id: string }) => sub.id === "00125").paymentStatus).toBeUndefined();
  await page.reload();
  await expect(page.getByText("Pausada", { exact: true })).toBeVisible();
});

test("estados explicam os recebimentos e cancelada destaca reativação sem excluir histórico", async ({ page }, testInfo) => {
  await page.clock.install({ time: new Date("2026-11-23T15:00:00Z") });
  const seed = initialState();
  const statuses = ["Ativa", "Pausada", "Cancelada"] as const;
  seed.subscriptions = seed.subscriptions.map((subscription, index) => ({ ...subscription, status: statuses[index], paymentStatus: undefined, date: "2026-11-25", items: [{ productId: "leite", quantity: 2, frequency: "Semanal" }] }));
  await page.addInitScript((state) => { if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(state)); }, seed);
  await page.goto("/minhas-assinaturas");
  await expect(page.getByRole("button", { name: /Excluir/ })).toHaveCount(0);
  const canceled = page.getByRole("article", { name: "Compra recorrente #00126 · Semanal", exact: true });
  await expect(canceled).toContainText("Sem novos recebimentos ou cobranças");
  await expect(canceled).toContainText("Nenhuma");
  await canceled.getByRole("link", { name: "Reativar", exact: true }).click();
  const stateInfo = page.getByRole("region", { name: "Estado da assinatura", exact: true });
  const actions = page.getByRole("navigation", { name: "Ações principais da assinatura", exact: true });
  await expect(stateInfo).toContainText("sem novas cobranças ou entregas");
  await expect(actions.getByRole("button", { name: "Reativar compra recorrente", exact: true })).toHaveClass(/primary/);
  await expect(actions.getByRole("button", { name: /Excluir|Cancelar|Pausar/ })).toHaveCount(0);
  await expect(page.locator(".cycle-steps")).toHaveCount(0);
  await expect(page.locator(".upcoming-deliveries")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Excluir histórico", exact: true })).toHaveCount(0);
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  if (testInfo.project.name === "mobile") await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: `test-results/${testInfo.project.name}-clear-canceled-status.png`, fullPage: true });
  await actions.getByRole("button", { name: "Reativar compra recorrente", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Manter cancelada", exact: true }).click();
  await expect(page.getByText("Cancelada", { exact: true })).toBeVisible();
  await actions.getByRole("button", { name: "Reativar compra recorrente", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirmar reativação", exact: true }).click();
  await page.reload();
  await expect(stateInfo).toContainText("Assinatura ativa");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  const original = before.subscriptions.find((subscription: { id: string }) => subscription.id === "00126");
  const reactivated = saved.subscriptions.find((subscription: { id: string }) => subscription.id === "00126");
  expect(reactivated).toMatchObject({ status: "Ativa", date: "2026-11-30", items: original.items, history: original.history });
  expect(saved.subscriptions).toHaveLength(3);
  expect(saved.cart).toEqual(before.cart);
  expect(saved.purchase).toEqual(before.purchase);
  await page.goto("/minhas-assinaturas/00125");
  await expect(stateInfo).toContainText("interrompidas temporariamente");
  await expect(actions.getByRole("button", { name: "Reativar compra recorrente", exact: true })).toBeEnabled();
  await expect(page.locator(".cycle-steps")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Excluir/ })).toHaveCount(0);
});
