import { test, expect } from "@playwright/test";

test("entrar aceita e-mail sem cadastro e senha de um caractere sem salvar a senha", async ({ page }, testInfo) => {
  await page.goto("/loja");
  const openMenu = async () => {
    const trigger = page.getByRole("button", { name: "Menu da conta" });
    if (testInfo.project.name === "desktop") await trigger.hover();
    else await trigger.click();
  };
  const menu = page.locator(testInfo.project.name === "mobile" ? "#mobile-store-menu" : "#account-dropdown");
  await openMenu();
  await expect(menu.getByRole("link", { name: /Compra recorrente/ })).toHaveCount(0);
  await menu.getByRole("link", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL("/entrar");
  await expect(page.getByLabel("Nome", { exact: true })).toHaveCount(0);
  await page.getByLabel("E-mail", { exact: true }).fill("sem-cadastro+teste@example.net");
  await page.getByLabel("Senha", { exact: true }).fill("!");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL("/loja");
  await page.reload();
  await openMenu();
  await expect(menu.getByText("Olá, Paulino!", { exact: true })).toBeVisible();
  await expect(menu.getByText("sem-cadastro+teste@example.net", { exact: true })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Compra recorrente", exact: testInfo.project.name === "mobile" })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("covabra-prototype-v1")!));
  expect(saved.customer.email).toBe("sem-cadastro+teste@example.net");
  expect(saved.customer.firstName).toBe("Paulino");
  expect(saved.customer.cpf).toBe("123.456.789-99");
  expect(saved.purchase.cpf).toBe("123.456.789-99");
  expect(saved.password).toBeUndefined();
  expect(saved.customer.password).toBeUndefined();
  expect(saved.purchase.password).toBeUndefined();
  await menu.getByRole("button", { name: "Sair", exact: true }).click();
  await page.goto("/entrar");
  await expect(page.getByLabel("Senha", { exact: true })).toHaveValue("");
});

test("login retoma o fluxo e avança para entrega sem repetir identificação", async ({ page }) => {
  await page.goto("/minhas-assinaturas");
  await expect(page.getByRole("heading", { name: "Entrar", exact: true })).toBeVisible();
  await page.getByLabel("E-mail", { exact: true }).fill("outro@example.org");
  await page.getByLabel("Senha", { exact: true }).fill("qualquer senha de teste");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL("/minhas-assinaturas");
  await expect(page.getByRole("heading", { name: "Minhas compras recorrentes", exact: true })).toBeVisible();
  await page.goto("/loja");
  await page.locator(".home-product").first().getByRole("button", { name: "Eu quero!", exact: true }).click();
  await page.goto("/carrinho");
  await page.getByRole("button", { name: "Criar compra recorrente", exact: true }).click();
  await page.getByRole("checkbox", { name: "Incluir Leite integral Shefa na compra recorrente" }).check();
  await page.locator(".subscription-product.selected").getByRole("button", { name: "Aumentar quantidade" }).click();

  await page.getByLabel("Frequência de Leite integral Shefa").selectOption("Semanal");
  await page.getByRole("button", { name: "Continuar para entrega" }).click();
  await expect(page).toHaveURL("/assinatura/entrega");
  await expect(page.getByRole("heading", { name: "Identifique-se para continuar" })).toHaveCount(0);
  await expect(page.getByLabel("Sobrenome", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Telefone", { exact: true })).toHaveCount(0);
  await expect(page.locator(".choice-grid").getByRole("button", { name: /^Casa / })).toBeVisible();
  await expect(page.locator(".choice-grid").getByRole("button", { name: /^Trabalho / })).toBeVisible();
  await page.getByRole("button", { name: "Continuar para pagamento" }).click();
  await page.getByRole("button", { name: "Adicionar cartão fictício" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Adicionar cartão", exact: true }).click();
  await page.getByRole("button", { name: "Revisar compra recorrente" }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Confirmar compra recorrente" }).click();
  await expect(page.getByRole("heading", { name: "Sua compra recorrente foi criada!" })).toBeVisible();
});
