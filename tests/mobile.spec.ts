import { test, expect } from "./fixtures";
import { addDays } from "../lib/utils";
import { saoPauloToday } from "../lib/delivery-date";
const routes = [
  "/",
  "/home",
  "/loja",
  "/recorrencias",
  "/comprar",
  "/cupons",
  "/entrar",
  "/cadastro",
  "/identificacao?next=/assinatura/entrega",
  "/listas",
  "/carrinho",
  "/assinatura/configurar",
  "/assinatura/entrega",
  "/assinatura/pagamento",
  "/assinatura/revisao",
  "/assinatura/sucesso",
  "/checkout",
  "/checkout/dados",
  "/checkout/entrega",
  "/checkout/pagamento",
  "/checkout/sucesso",
  "/minhas-assinaturas",
  "/minhas-assinaturas/financeiro",
  "/minhas-assinaturas/00124",
  "/minhas-assinaturas/00124/editar",
  "/minhas-assinaturas/00124/historico",
  "/operacao",
  "/operacao/assinaturas/00124",
  "/pagina-inexistente",
];
async function seed(page: import("@playwright/test").Page) {
  await page.goto("/carrinho");
  await page
    .getByRole("button", { name: "Criar compra recorrente", exact: true })
    .click();
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("covabra-prototype-v1")!);
    state.draft.items = state.cart.slice(0, 2);
    state.draft.frequencyPending = [];
    state.lastCreated = "00124";
    state.purchase = {
      email: "cliente@example.com",
      firstName: "Robson",
      lastName: "Cliente",
      cpf: "12345678901",
      phone: "11999999999",
      addressId: "casa",
      paymentId: "master",
    };
    localStorage.setItem("covabra-prototype-v1", JSON.stringify(state));
  });
}
for (const viewport of [{ width: 320, height: 740 }, { width: 360, height: 800 }, { width: 390, height: 844 }, { width: 430, height: 932 }, { width: 768, height: 1024 }, { width: 844, height: 390 }, { width: 932, height: 430 }, { width: 1024, height: 768 }]) {
  test(`todas as telas cabem em ${viewport.width}x${viewport.height} com controles de toque`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile");
    test.setTimeout(180000);
    await page.setViewportSize(viewport);
    await seed(page);
    const scheduledDate = addDays(saoPauloToday(), 2);
    await page.evaluate((date) => {
      const state = JSON.parse(localStorage.getItem("covabra-prototype-v1")!);
      state.subscriptions[0] = { ...state.subscriptions[0], name: "Casa · Essenciais da família para as próximas semanas", date, cycleDeliveries: undefined, items: [{ productId: "leite", quantity: 2, frequency: "Semanal" }] };
      localStorage.setItem("covabra-prototype-v1", JSON.stringify(state));
    }, scheduledDate);
    const review = `/minhas-assinaturas/00124/proxima-entrega?ciclo=Semanal&ocorrencia=${scheduledDate}`;
    const failures: unknown[] = [];
    for (const route of [...routes, review]) {
      await page.goto(route);
      await expect(page.locator("main h1").first()).toBeVisible();
      const result = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        outside: [...document.querySelectorAll<HTMLElement>("main *, header *")].filter((el) => {
          const rect = el.getBoundingClientRect();
          if (!rect.width || !rect.height || rect.right <= innerWidth + 1 && rect.left >= -1) return false;
          for (let parent = el.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
            if (["auto", "scroll"].includes(getComputedStyle(parent).overflowX) && parent.scrollWidth > parent.clientWidth) return false;
          }
          return getComputedStyle(el).position !== "absolute" && getComputedStyle(el).position !== "fixed";
        }).slice(0, 6).map((el) => el.tagName + "." + el.className),
        smallControls: [
          ...document.querySelectorAll<HTMLElement>(
            "main button:not(.hero-dots button), main select, main input:not([type='checkbox']):not([type='radio']), main textarea, main summary, main a.btn, main a.text-action, main a.card-link, header button, .mobile-bottom-nav a, .mobile-bottom-nav button",
          ),
        ]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5);
          })
          .map(
            (el) => ({
              label: el.getAttribute("aria-label") || el.textContent?.slice(0, 40),
              width: Math.round(el.getBoundingClientRect().width),
              height: Math.round(el.getBoundingClientRect().height),
            }),
          ),
        zoomInputs: [
          ...document.querySelectorAll<HTMLElement>(
            "input:not([type='checkbox']):not([type='radio']), select, textarea",
          ),
        ]
          .filter(
            (el) =>
              el.getBoundingClientRect().width > 0 &&
              parseFloat(getComputedStyle(el).fontSize) < 16,
          )
          .map((el) => el.getAttribute("aria-label") || el.tagName),
      }));
      if (result.overflow || result.outside.length || result.smallControls.length || result.zoomInputs.length) failures.push({ route, ...result });
      if (viewport.width <= 430 && route.endsWith("/00124")) {
        const timeline = page.locator(".cycle-steps");
        const lineWidth = (await timeline.boundingBox())!.width;
        const rowWidth = (await timeline
          .locator(":scope > div")
          .first()
          .boundingBox())!.width;
        expect(rowWidth).toBeGreaterThanOrEqual(lineWidth - 1);
      }
    }
    expect(failures, JSON.stringify(failures, null, 2)).toEqual([]);
  });
}
test("menu e modais funcionam em telas pequenas e na horizontal", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile");
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/loja");
    await page.getByRole("button", { name: "Menu da conta" }).tap();
    const bounds = await page.locator("#mobile-store-menu").boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    await page
      .getByRole("link", { name: "Minhas listas", exact: true })
      .click();
    await expect(page).toHaveURL("/listas");
    await page.goto("/recorrencias");
    await page
      .getByRole("button", { name: "Criar minha compra recorrente" })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    const modal = await page.getByRole("dialog").boundingBox();
    expect(modal!.width).toBeLessThanOrEqual(width - 24);
    await page.getByRole("button", { name: /Do catálogo de produtos/ }).click();
    await expect(page.getByRole("searchbox", { name: "Buscar no catálogo de produtos" })).toBeVisible();
    await page.goto("/minhas-assinaturas/00124");
    await page
      .getByRole("button", { name: "Pausar compra recorrente", exact: true })
      .click();
    await page.setViewportSize({ width: 844, height: 390 });
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const landscape = await dialog.boundingBox();
    expect(landscape!.height).toBeLessThanOrEqual(374);
    await page.getByRole("button", { name: "15 dias", exact: true }).click();
    await page
      .getByRole("button", { name: "Confirmar pausa", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    await page
      .getByRole("button", { name: "Reativar compra recorrente", exact: true })
      .click();
  }
});
