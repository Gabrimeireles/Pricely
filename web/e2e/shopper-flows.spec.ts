import { expect, test } from '@playwright/test';

import { adminUser, mockApi, signIn } from './support/mock-api';

test('lista → resultado da otimização → checklist marca item comprado', async ({ page }) => {
  const api = await mockApi(page);
  await signIn(page);

  await page.goto('/otimizacao/list-1');
  await expect(page.getByRole('heading', { name: 'Resultado da otimização' })).toBeVisible();
  await expect(page.getByText('Unidade Vila Mariana').first()).toBeVisible();

  await page.getByRole('button', { name: 'Abrir checklist' }).click();
  await expect(page).toHaveURL(/\/listas\/list-1\/checklist$/);

  const checkbox = page.getByRole('checkbox', { name: 'Marcar Arroz tipo 1 5kg como comprado' });
  await checkbox.click();
  await expect(checkbox).toBeChecked();
  expect(api.calls).toContainEqual(
    expect.objectContaining({
      method: 'PATCH',
      path: '/shopping-lists/list-1/items/item-1/purchase-status',
      body: { purchaseStatus: 'purchased' },
    }),
  );
});

test('envio de nota fiscal mostra a nota recebida', async ({ page }) => {
  const api = await mockApi(page, {
    extra: ({ method, path }) =>
      method === 'POST' && path === '/receipts'
        ? { id: 'receipt-1', storeName: 'Mercado Teste', parseStatus: 'queued', moderationStatus: 'pending', rewardEligibilityStatus: 'eligible_pending', processingStatus: 'queued' }
        : undefined,
  });
  await signIn(page);

  await page.goto('/notas');
  await page.fill('#receipt-store', 'Mercado Teste');
  await page.fill('#receipt-item', 'Arroz tipo 1 5kg');
  await page.fill('#receipt-price', '21.90');
  await page.getByRole('button', { name: 'Enviar nota' }).click();

  await expect(page.getByText('Nota recebida')).toBeVisible();
  const sent = api.calls.find((c) => c.method === 'POST' && c.path === '/receipts');
  expect(sent?.body).toMatchObject({
    storeName: 'Mercado Teste',
    items: [expect.objectContaining({ rawProductName: 'Arroz tipo 1 5kg', unitPrice: 21.9 })],
  });
});

test('dashboard bloqueia cliente sem papel de admin', async ({ page }) => {
  await mockApi(page);
  await signIn(page);
  await page.goto('/dashboard');
  await expect(page.getByText('Acesso restrito')).toBeVisible();
});

test('dashboard admin carrega métricas reais da API', async ({ page }) => {
  await mockApi(page, { user: adminUser });
  await signIn(page, adminUser.email);
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Visão geral', level: 1 })).toBeVisible();
  await expect(page.getByText('Usuários ativos')).toBeVisible();
  // 137 ofertas vem de /admin/metrics: prova que o painel lê a API, não dado fixo.
  await expect(page.getByText('137', { exact: true }).first()).toBeVisible();
});
