import { expect, test } from '@playwright/test';

import { mockApi, signIn } from './support/mock-api';

test.describe('ShopperShell golden path', () => {
  test('home sem login mostra botão Entrar e não-autenticado não acessa /listas', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();

    await page.goto('/listas');
    await expect(page).toHaveURL(/\/entrar/);
  });

  test('login → home → ofertas → listas → histórico (golden path autenticado)', async ({ page }) => {
    await mockApi(page);

    // 1. Login
    await signIn(page);
    await expect(page).toHaveURL(/\/(listas)?$/);

    // 2. Home
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText('Sair')).toBeVisible();
    await expect(page.getByText('CP')).toBeVisible();

    // 3. Ofertas — devem carregar dados reais
    await page.goto('/ofertas');
    await expect(page.getByRole('heading', { name: 'Ofertas', level: 1 })).toBeVisible();
    await expect(page.getByText('Arroz Camil tipo 1 5kg')).toBeVisible({ timeout: 5000 });

    // 4. Listas — rota protegida, deve funcionar logado
    await page.goto('/listas');
    await expect(page).not.toHaveURL(/entrar/);
    await expect(page.getByRole('heading', { name: 'Minhas listas', level: 1 })).toBeVisible();

    // 5. Histórico
    await page.goto('/historico');
    await expect(page.getByRole('heading', { name: 'Histórico', level: 1 })).toBeVisible();

    // 6. Logout → redireciona para /entrar
    await page.click('button:has-text("Sair")');
    await expect(page).toHaveURL(/\/entrar/);
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
  });

  test('/cupons mostra estado em breve', async ({ page }) => {
    await mockApi(page);
    await page.goto('/cupons');
    await expect(page.getByText('Cupons em breve')).toBeVisible();
  });

  test('bell carrega notificações reais e mostra sem notificações', async ({ page }) => {
    await mockApi(page);
    await signIn(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Notificações' }).click();
    await expect(page.getByText('Nenhuma notificação ainda.')).toBeVisible();
  });
});
