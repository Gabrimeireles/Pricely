// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MonetaryPrivacyProvider } from '@/app/monetary-privacy-context';
import { ThemeProvider } from '@/app/theme-context';
import { TooltipProvider } from '@/components/ui/tooltip';
import { resetPricely } from '@/test/pricely-mock';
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
});
