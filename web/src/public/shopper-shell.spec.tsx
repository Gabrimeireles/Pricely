// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { profileSnapshot } from '@/app/mock-data';
import { MonetaryPrivacyProvider } from '@/app/monetary-privacy-context';
import { ThemeProvider } from '@/app/theme-context';
import { TooltipProvider } from '@/components/ui/tooltip';
import { pricely, resetPricely } from '@/test/pricely-mock';
import { TestQueryProvider } from '@/test/query-client';

import type * as Api from '@/app/api';

import { ShopperShell } from './shopper-shell';

vi.mock('@/app/pricely-context', () => import('@/test/pricely-mock'));
vi.mock('@/app/api', async (importOriginal) => ({
  ...(await importOriginal<typeof Api>()),
  fetchNotifications: vi.fn().mockResolvedValue([]),
}));

function renderShellAt(path: string) {
  return render(
    <TestQueryProvider>
      <ThemeProvider>
        <MonetaryPrivacyProvider>
          <TooltipProvider>
            <MemoryRouter initialEntries={[path]}>
              <Routes>
                <Route element={<ShopperShell />}>
                  <Route path="/listas" element={<div>minhas listas</div>} />
                  <Route path="/" element={<div>início</div>} />
                </Route>
                <Route path="/entrar" element={<div>tela de entrar</div>} />
              </Routes>
            </MemoryRouter>
          </TooltipProvider>
        </MonetaryPrivacyProvider>
      </ThemeProvider>
    </TestQueryProvider>,
  );
}

beforeEach(() => {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
});

afterEach(() => cleanup());

describe('ShopperShell', () => {
  it('sends a signed-out visitor on a protected route to sign-in', () => {
    resetPricely({
      accessToken: null,
      isAuthenticated: false,
      isBootstrapping: false,
      currentUser: null,
    });
    renderShellAt('/listas');
    expect(screen.getByText('tela de entrar')).toBeTruthy();
  });

  it('waits for the session bootstrap before redirecting', () => {
    resetPricely({
      accessToken: null,
      isAuthenticated: false,
      isBootstrapping: true,
      currentUser: null,
    });
    renderShellAt('/listas');
    expect(screen.queryByText('tela de entrar')).toBeNull();
  });

  it('asks a signed-in shopper without a city to choose one', () => {
    resetPricely({
      isAuthenticated: true,
      isBootstrapping: false,
      cityId: null,
      locationPreferencesLoaded: true,
    });
    renderShellAt('/');
    expect(screen.getByText('Escolha sua cidade')).toBeTruthy();
  });

  it('welcomes a new shopper with a single dialog and keeps location available in the header', () => {
    sessionStorage.removeItem('pricely_dismissed_loc_city');
    const firstCity = pricely.cities[0];
    resetPricely({
      isAuthenticated: true,
      isBootstrapping: false,
      cityId: null,
      locationPreferencesLoaded: true,
    });
    renderShellAt('/');
    expect(screen.getByText('Escolha sua cidade')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: new RegExp(firstCity.name) }));
    resetPricely({
      isAuthenticated: true,
      isBootstrapping: false,
      cityId: firstCity.id,
      locationPreferencesLoaded: true,
    });
    // Remonta com a cidade já salva: o aviso de localização não deve voltar a abrir.
    cleanup();
    renderShellAt('/');

    expect(screen.queryByText('Escolha sua cidade')).toBeNull();
    expect(screen.queryByText('Encontrar lojas próximas')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Adicionar localização' }));
    expect(screen.getByText('Encontrar lojas próximas')).toBeTruthy();
  });

  it('does not ask for a city once one is set', () => {
    resetPricely({
      isAuthenticated: true,
      isBootstrapping: false,
      cityId: 'sao-paulo-sp',
      locationPreferencesLoaded: false,
    });
    renderShellAt('/');
    expect(screen.queryByText('Escolha sua cidade')).toBeNull();
  });

  it('does not advertise a Premium plan that cannot be bought', () => {
    resetPricely({ isAuthenticated: true, isBootstrapping: false, cityId: 'sao-paulo-sp' });
    renderShellAt('/');
    expect(screen.queryByText('Pricely Plus')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Conhecer' })).toBeNull();
  });

  it('offers the bottom navigation with the five main destinations', () => {
    resetPricely({ isAuthenticated: true, isBootstrapping: false, cityId: 'sao-paulo-sp', locationPreferencesLoaded: false });
    renderShellAt('/');
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    const links = Array.from(nav.querySelectorAll('a')).map((a) => [a.textContent, a.getAttribute('href')]);
    expect(links).toEqual([
      ['Início', '/'],
      ['Lista', '/listas'],
      ['Ofertas', '/ofertas'],
      ['Notas', '/notas'],
    ]);
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe('Início');
  });

  it('offers a skip link to the main content as the first focus stop', () => {
    resetPricely({ isAuthenticated: true, isBootstrapping: false, cityId: 'sao-paulo-sp', locationPreferencesLoaded: false });
    const { container } = renderShellAt('/');
    const first = container.querySelector('a');
    expect(first?.textContent).toBe('Pular para o conteúdo');
    expect(first?.getAttribute('href')).toBe('#conteudo');
    expect(container.querySelector('main#conteudo')).toBeTruthy();
  });

  it('reaches every other destination from the "Mais" sheet on mobile', async () => {
    resetPricely({ isAuthenticated: true, isBootstrapping: false, cityId: 'sao-paulo-sp', locationPreferencesLoaded: false });
    renderShellAt('/');
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Mais' }));
    const sheet = await screen.findByRole('dialog', { name: 'Mais' });
    const links = Array.from(sheet.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/lojas', '/cupons', '/historico', '/configuracoes']);
  });

  it('words the premium balance as list credits with the right plural', () => {
    const base = { isAuthenticated: true, isBootstrapping: false, cityId: 'sao-paulo-sp' };
    const profile = (n: number) => ({ ...profileSnapshot, entitlementPlan: 'premium' as const, availableOptimizationTokens: n });
    resetPricely({ ...base, profile: profile(3) });
    renderShellAt('/');
    expect(screen.getByText('3 créditos de lista')).toBeTruthy();
    cleanup();
    resetPricely({ ...base, profile: profile(1) });
    renderShellAt('/');
    expect(screen.getByText('1 crédito de lista')).toBeTruthy();
  });
});
