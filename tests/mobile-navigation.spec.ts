import { test, expect } from "./fixtures";

test("rotação mantém o menu de toque e avisos não cobrem a navegação", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile");
  test.setTimeout(45000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/loja");
  const bottom = page.getByRole("navigation", { name: "Navegação mobile" });
  await bottom.getByRole("button", { name: "Categorias", exact: true }).click();
  const menu = page.getByRole("dialog");
  await expect(menu).toBeVisible();
  await page.setViewportSize({ width: 932, height: 430 });
  await expect(menu).toBeVisible();
  await expect(bottom).toBeVisible();
  const bounds = await menu.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(430);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(menu).toHaveCount(0);
  await expect(bottom).toBeHidden();
  for (const viewport of [{ width: 320, height: 740 }, { width: 932, height: 430 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/loja");
    const milk = page.locator(".home-product").first();
    await milk.getByRole("button", { name: "Adicionar Leite integral Shefa à minha lista", exact: true }).click();
    const toast = page.locator(".toast");
    await expect(toast).toBeVisible();
    const notice = await toast.boundingBox();
    const nav = await bottom.boundingBox();
    expect(notice!.y + notice!.height).toBeLessThanOrEqual(nav!.y - 8);
    await toast.getByRole("button", { name: "Fechar aviso", exact: true }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `test-results/mobile-navigation-${viewport.width}.png` });
  }
});
test("navegacao mobile segue o Covabra e preserva acesso a recorrencia", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile");
  await page.goto("/loja");
  const bottom = page.getByRole("navigation", { name: "Navegação mobile" });
  await expect(bottom).toBeVisible();
  await expect(page.locator(".department-navigation")).toBeHidden();
  const rect = await bottom.boundingBox();
  expect(rect!.y + rect!.height).toBeLessThanOrEqual(
    page.viewportSize()!.height,
  );
  await page.getByRole("button", { name: "Abrir menu de categorias" }).click();
  const menu = page.getByRole("dialog");
  await expect(menu).toBeVisible();
  await page.screenshot({ path: "test-results/mobile-categories-drawer.png" });
  await menu.getByRole("link", { name: /Compra recorrente Covabra/ }).click();
  await expect(page).toHaveURL("/recorrencias");
  await expect(menu).toHaveCount(0);
  await bottom.getByRole("button", { name: "Categorias" }).click();
  await menu.getByRole("link", { name: "Mercearia", exact: true }).click();
  await expect(page).toHaveURL(/categoria=Mercearia/);
  await bottom.getByRole("link", { name: "Cupons" }).click();
  await expect(page).toHaveURL("/cupons");
  await bottom.getByRole("link", { name: "Início" }).click();
  const shelf = page.locator(".home-product-grid").first();
  expect(await shelf.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
    true,
  );
  await shelf.evaluate((el) => {
    el.scrollLeft = 180;
  });
  expect(await shelf.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  await bottom.getByRole("link", { name: "Carrinho" }).click();
  await expect(page).toHaveURL("/carrinho");
  await expect(bottom).toHaveCount(0);
});
