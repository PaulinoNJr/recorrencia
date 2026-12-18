import { test, expect } from "@playwright/test";
import { initialState } from "../data/subscriptions";
import { products } from "../data/products";
import { changeDelivery, deliveryReviewHref, reviewDelivery } from "../lib/pre-delivery";
import { consolidationOffers, planRecurringDeliveries } from "../lib/recurring-deliveries";
import { projectRecurringCosts } from "../lib/recurring-finance";
import { accountReturnPath } from "../lib/account-navigation";

const today = "2026-11-23";
const identity = { subscriptionId: "00301", frequency: "Semanal" as const, scheduledDate: "2026-11-25" };
function seedState() {
  const state = initialState();
  state.subscriptions = [{ ...state.subscriptions[0], id: identity.subscriptionId, name: "Essenciais da semana", date: identity.scheduledDate, history: [{ id: "past", date: "2026-11-18", status: "Pedido entregue", amount: 99 }], items: [{ productId: "leite", quantity: 2, frequency: "Semanal" }, { productId: "feijao", quantity: 1, frequency: "Semanal" }] }];
  return state;
}

test("ajustes valem para uma ocorrência e recalculam preço e frete com o catálogo atual", () => {
  const state = seedState();
  const before = JSON.stringify(state);
  const changed = changeDelivery(state, identity, { items: [{ productId: "leite", quantity: 55, frequency: "Semanal" }], date: "2026-11-30", period: "12h às 18h", addressId: "trabalho", paymentId: "visa" }, today);
  const planned = planRecurringDeliveries(changed.subscriptions, today, undefined, undefined, changed.deliveryConsolidations, changed.deliveryAdjustments);
  expect(planned[0]).toMatchObject({ date: "2026-11-30", productsCents: 30195, freightCents: 0, totalCents: 30195, addressId: "trabalho", paymentId: "visa" });
  expect(planned[1]).toMatchObject({ date: "2026-12-02", productsCents: 1897, freightCents: 990, addressId: "casa", paymentId: "master" });
  expect(reviewDelivery(changed, identity.subscriptionId, "2026-11-29", identity.frequency, identity.scheduledDate)?.date).toBe("2026-11-30");
  expect(changed.subscriptions).toEqual(state.subscriptions);
  expect(changed.cart).toEqual(state.cart);
  expect(changed.draft).toEqual(state.draft);
  expect(changed.purchase).toEqual(state.purchase);
  expect(JSON.stringify(state)).toBe(before);
  const milk = products.find((product) => product.id === "leite")!;
  const price = milk.price;
  try {
    milk.price = 6.49;
    expect(reviewDelivery(state, identity.subscriptionId, today, identity.frequency, identity.scheduledDate)?.productsCents).toBe(2097);
  } finally { milk.price = price; }
});

test("pular zera somente a ocorrência escolhida e um aviso antigo não edita outro ciclo", () => {
  expect(accountReturnPath(deliveryReviewHref(identity))).toBe(deliveryReviewHref(identity));
  expect(accountReturnPath("//example.com/minhas-assinaturas/00301/proxima-entrega")).toBe("/loja");
  expect(accountReturnPath(deliveryReviewHref(identity) + "&next=https://example.com")).toBe("/loja");
  const state = seedState();
  const skipped = changeDelivery(state, identity, { skipped: true }, today);
  const finance = projectRecurringCosts(skipped.subscriptions, today, skipped.deliveryConsolidations, skipped.deliveryAdjustments);
  expect(finance.months[0].totalCents).toBe(0);
  expect(finance.upcomingCharges[0].date).toBe("2026-12-02");
  const restored = changeDelivery(skipped, identity, { skipped: false }, today);
  expect(projectRecurringCosts(restored.subscriptions, today, restored.deliveryConsolidations, restored.deliveryAdjustments).months[0].totalCents).toBe(2887);
  expect(changeDelivery(state, identity, { skipped: true }, "2026-11-26")).toBe(state);
  for (const patch of [{ date: "" }, { date: "2026-12-02" }, { items: [] }, { addressId: "missing" }, { paymentId: "missing" }]) expect(changeDelivery(state, identity, patch, today)).toBe(state);
});

test("central recalcula o frete compartilhado e permite reunir ocorrências ajustadas", () => {
  const state = seedState();
  state.subscriptions.push({ ...state.subscriptions[0], id: "00302", name: "Compra mensal", date: "2026-11-28", items: [{ productId: "papel", quantity: 1, frequency: "Mensal" }] });
  const offer = consolidationOffers(state.subscriptions, today)[0];
  state.deliveryConsolidations = [{ id: offer.id, addressId: offer.addressId, date: offer.date, period: offer.period, members: offer.members.map((member) => ({ subscriptionId: member.subscriptionId, frequency: member.frequency, originalDate: member.scheduledDate, originalPeriod: member.originalPeriod })) }];
  const changed = changeDelivery(state, identity, { items: [{ productId: "leite", quantity: 55, frequency: "Semanal" }] }, today);
  const shared = planRecurringDeliveries(changed.subscriptions, today, undefined, undefined, changed.deliveryConsolidations, changed.deliveryAdjustments).filter((delivery) => delivery.consolidationId);
  expect(shared).toHaveLength(2);
  expect(shared.reduce((sum, delivery) => sum + delivery.freightCents, 0)).toBe(0);
  const rerouted = changeDelivery(state, identity, { addressId: "trabalho", date: "2026-11-28", period: "08h às 12h" }, today);
  const separated = planRecurringDeliveries(rerouted.subscriptions, today, undefined, undefined, rerouted.deliveryConsolidations, rerouted.deliveryAdjustments).slice(0, 2);
  expect(separated.every((delivery) => !delivery.sharedFreight)).toBe(true);
  expect(separated.every((delivery) => delivery.date === "2026-11-28")).toBe(true);
  expect(separated.reduce((sum, delivery) => sum + delivery.freightCents, 0)).toBe(1980);
});

test("aviso abre a central e permite ajustar produtos, entrega, cartão e pular sem alterar a recorrência", async ({ page }, testInfo) => {
  await page.clock.install({ time: new Date("2026-11-23T15:00:00Z") });
  await page.addInitScript((state) => { if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(state)); }, seedState());
  await page.goto("/loja");
  const notice = page.getByRole("complementary", { name: "Aviso de próxima entrega", exact: true });
  await expect(notice).toContainText("Essenciais da semana");
  await notice.getByRole("link", { name: "Abrir central pré-entrega", exact: true }).click();
  await expect(page).toHaveURL(deliveryReviewHref(identity));
  const summary = page.getByRole("complementary", { name: "Resumo desta entrega", exact: true });
  await expect(summary).toContainText("R$ 28,87");
  const original = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  await page.getByRole("button", { name: "Adicionar produtos", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const milk = dialog.getByRole("article", { name: "Leite integral Shefa", exact: true });
  await milk.getByRole("button", { name: "Aumentar quantidade", exact: true }).click();
  await dialog.getByRole("searchbox", { name: "Buscar produtos para esta entrega", exact: true }).fill("papel");
  await dialog.getByRole("button", { name: "Adicionar Papel higiênico folha dupla a esta entrega", exact: true }).click();
  await expect(dialog).toContainText("R$ 57,26");
  await dialog.getByRole("button", { name: "Salvar produtos desta entrega", exact: true }).click();
  await expect(summary).toContainText("R$ 57,26");
  await page.getByRole("button", { name: "Remover Feijão carioca Broto Legal desta entrega", exact: true }).click();
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(page.getByRole("article", { name: "Feijão carioca Broto Legal", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Remover Feijão carioca Broto Legal desta entrega", exact: true }).click();
  await dialog.getByRole("button", { name: "Remover produto desta entrega", exact: true }).click();
  await expect(summary).toContainText("R$ 49,27");
  await page.getByRole("button", { name: "Editar entrega", exact: true }).click();
  await dialog.getByRole("button", { name: /Trabalho/ }).click();
  await dialog.getByLabel("Data de entrega", { exact: true }).fill("2026-11-27");
  await dialog.getByRole("button", { name: /Tarde/ }).click();
  await dialog.getByRole("button", { name: "Salvar entrega", exact: true }).click();
  await page.getByRole("button", { name: "Editar cartão", exact: true }).click();
  await dialog.getByRole("button", { name: /Visa/ }).click();
  await dialog.getByRole("button", { name: "Salvar cartão desta entrega", exact: true }).click();
  await page.reload();
  await expect(summary).toContainText("27/11/2026");
  await expect(page.getByRole("region", { name: "Data e endereço", exact: true })).toContainText("Trabalho");
  await expect(page.getByRole("region", { name: "Cartão desta entrega", exact: true })).toContainText("Visa · final 9012");
  if (testInfo.project.name === "mobile") await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: `test-results/${testInfo.project.name}-pre-delivery-center.png`, fullPage: true });
  await page.getByRole("button", { name: "Pular entrega", exact: true }).click();
  await dialog.getByRole("button", { name: "Pular somente esta entrega", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Entrega pulada", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Confirmação de entrega pulada", exact: true })).toContainText("02/12/2026");
  await page.getByRole("button", { name: "Desfazer pulo", exact: true }).click();
  await expect(summary).toContainText("R$ 49,27");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  expect(saved.subscriptions).toEqual(original.subscriptions);
  expect(saved.cart).toEqual(original.cart);
  expect(saved.draft).toEqual(original.draft);
  expect(saved.purchase).toEqual(original.purchase);
});

test("aviso antigo e assinatura pausada não permitem editar outra entrega", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-23T15:00:00Z") });
  const seed = seedState();
  seed.subscriptions.push({ ...seed.subscriptions[0], id: "00302", status: "Pausada" });
  await page.addInitScript((state) => { if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(state)); }, seed);
  await page.goto(deliveryReviewHref({ ...identity, scheduledDate: "2026-11-18" }));
  await expect(page.getByRole("heading", { name: "Este aviso não está mais disponível", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Editar produtos", exact: true })).toHaveCount(0);
  await page.goto(deliveryReviewHref({ ...identity, subscriptionId: "00302" }));
  await expect(page.getByRole("heading", { name: "Recorrência pausada", exact: true })).toBeVisible();
});

test("remover o último produto exige confirmar o pulo e não gera frete vazio", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-23T15:00:00Z") });
  const seed = seedState();
  seed.subscriptions[0].items = seed.subscriptions[0].items.slice(0, 1);
  await page.addInitScript((state) => { if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(state)); }, seed);
  await page.goto(deliveryReviewHref(identity));
  await page.getByRole("button", { name: "Remover Leite integral Shefa desta entrega", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("último produto");
  await page.getByRole("dialog").getByRole("button", { name: "Pular somente esta entrega", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Entrega pulada", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Confirmação de entrega pulada", exact: true })).toContainText("R$ 0,00");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  expect(saved.subscriptions[0].items).toEqual(seed.subscriptions[0].items);
  expect(saved.cart).toEqual(seed.cart);
});

test("login pelo aviso preserva a frequência e a ocorrência do link", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-23T15:00:00Z") });
  const seed = seedState();
  await page.addInitScript((state) => { if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(state)); }, seed);
  await page.goto(`/entrar?next=${encodeURIComponent(deliveryReviewHref(identity))}`);
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill(seed.customer!.email);
  await page.getByLabel("Senha", { exact: true }).fill("teste");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(deliveryReviewHref(identity));
  await expect(page.getByRole("heading", { name: "Central pré-entrega", exact: true })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Resumo desta entrega", exact: true })).toContainText("25/11/2026");
});

test("trocar de conta preserva o link do aviso e não expõe a recorrência anterior", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-23T15:00:00Z") });
  const seed = seedState();
  seed.customer = null;
  seed.deliveryAdjustments = [{ ...identity, items: [{ productId: "leite", quantity: 55, frequency: "Semanal" }] }];
  seed.deliveryConsolidations = [{ id: "old-account-group", addressId: "casa", date: "2026-11-25", period: "08h às 12h", members: [{ subscriptionId: "00301", frequency: "Semanal", originalDate: "2026-11-25", originalPeriod: "08h às 12h" }, { subscriptionId: "00302", frequency: "Semanal", originalDate: "2026-11-25", originalPeriod: "08h às 12h" }] }];
  await page.addInitScript((state) => { if (!localStorage.getItem("covabra-prototype-v1")) localStorage.setItem("covabra-prototype-v1", JSON.stringify(state)); }, seed);
  await page.goto(deliveryReviewHref(identity));
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill("outra-conta@example.com");
  await page.getByLabel("Senha", { exact: true }).fill("teste");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(deliveryReviewHref(identity));
  await expect(page.getByRole("heading", { name: "Recorrência não encontrada", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Editar produtos", exact: true })).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  expect(saved.deliveryAdjustments).toEqual([]);
  expect(saved.deliveryConsolidations).toEqual([]);
});
