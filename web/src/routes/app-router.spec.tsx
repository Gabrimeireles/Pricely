// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PricelyContextValue } from '@/app/pricely-context';
import { ThemeProvider } from '@/app/theme-context';
import { MonetaryPrivacyProvider } from '@/app/monetary-privacy-context';
import { TooltipProvider } from '@/components/ui/tooltip';
import { resetPricely } from '@/test/pricely-mock';
import { TestQueryProvider } from '@/test/query-client';

import { appRoutes } from './app-routes';

vi.mock('@/app/pricely-context', () => import('@/test/pricely-mock'));

const adminSession: Partial<PricelyContextValue> = {
  accessToken: 'token',
  currentUser: {
    id: 'admin-1',
    email: 'admin@pricely.local',
    displayName: 'Admin',
    role: 'admin',
  },
  isAuthenticated: true,
};

function arrangePricely(overrides: Partial<PricelyContextValue> = {}) {
  resetPricely({
    accessToken: null,
    currentUser: null,
    isAuthenticated: false,
    cities: [],
    lists: [],
    profile: {
      totalEstimatedSavings: 0,
      listsCreated: 0,
      receiptsShared: 0,
      invalidPromotionReports: 0,
      entitlementPlan: 'free',
      entitlementStatus: 'active',
      availableOptimizationTokens: 0,
      monthlyFreeOptimizationTokens: 2,
      billingEnabled: false,
      checkoutEnabled: false,
    },
    ...overrides,
  });
}

vi.mock('@/app/api', async () => {
  const actual = await vi.importActual('@/app/api');
  return {
    ...actual,
    fetchAdminReceiptProcessing: vi.fn().mockResolvedValue([]),
    fetchAdminReceiptProcessingDetail: vi.fn().mockResolvedValue({
      id: 'receipt-1',
      storeName: 'Mercado Centro',
      storeCnpj: '00.000.000/0001-00',
      parseStatus: 'queued',
      trustLevel: 'trusted',
      moderationStatus: 'pending',
      rewardEligibilityStatus: 'eligible_pending',
      reviewReason: null,
      purchaseDate: null,
      createdAt: '2026-05-15T10:00:00Z',
      updatedAt: '2026-05-15T10:00:00Z',
      owner: {
        id: 'admin-1',
        displayName: 'Admin',
        email: 'admin@pricely.local',
      },
      processingJob: null,
      quality: {
        score: 95,
        label: 'Alta qualidade',
        usefulLineItemsCount: 1,
        matchedLineItemsCount: 1,
        unmatchedLineItemsCount: 0,
        generatedOffersCount: 1,
        comparableOffersCount: 0,
      },
      reward: {
        statusLabel: 'Reward pendente',
        points: 100,
        optimizationTokens: 1,
      },
      extractedPayload: {
        accessKey: null,
        sefazUrl: null,
        rawReference: null,
        purchaseDate: null,
        lineItemCount: 1,
        totalAmount: 10,
      },
      lineItems: [],
      priceMovements: [],
    }),
  };
});

vi.mock('@/app/theme-context', async () => {
  const actual = await vi.importActual('@/app/theme-context');
  return {
    ...actual,
    useTheme: () => ({
      theme: 'light',
      toggleTheme: () => undefined,
    }),
  };
});

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }),
});

// jsdom troca o AbortSignal e o Request do Node recusa o dele quando o React Router
// carrega rota lazy; resolvemos os lazy() da árvore real antes de montar o router.
async function resolveLazy(routes: RouteObject[]): Promise<RouteObject[]> {
  return Promise.all(
    routes.map(async ({ lazy, children, ...route }) => {
      const loaded = typeof lazy === 'function' ? await lazy() : {};
      return { ...route, ...loaded, children: children && (await resolveLazy(children)) } as RouteObject;
    }),
  );
}

async function renderRoute(initialEntry: string) {
  const router = createMemoryRouter(await resolveLazy(appRoutes), {
    initialEntries: [initialEntry],
  });

  return render(
    <TestQueryProvider>
      <TooltipProvider>
        <ThemeProvider>
          <MonetaryPrivacyProvider>
            <RouterProvider router={router} />
          </MonetaryPrivacyProvider>
        </ThemeProvider>
      </TooltipProvider>
    </TestQueryProvider>,
  );
}

beforeEach(() => {
  arrangePricely();
});

afterEach(() => {
  cleanup();
});

describe('application routes', () => {
  it('renders the sign-in page', async () => {
    await renderRoute('/entrar');

    expect((await screen.findAllByText('Sua conta para comprar melhor')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeTruthy();
    expect(screen.getAllByLabelText('Pricely').length).toBeGreaterThan(0);
  });

  it('offers no sign-in controls or claims the product cannot back', async () => {
    await renderRoute('/entrar');
    await screen.findAllByText('Sua conta para comprar melhor');

    // Sem OAuth, sem fluxo de redefinição, sem sessão persistente opcional e sem dado de uso: não prometa.
    for (const text of [/Google/, /Esqueci minha senha/, /Lembrar de mim/, /Milh[oõ]es de brasileiros/, /tempo real/, /Termos de Uso/]) {
      expect(screen.queryByText(text)).toBeNull();
    }
  });

  it('blocks the admin overview route for a non-admin session', async () => {
    await renderRoute('/dashboard');

    expect(await screen.findByText('Acesso restrito')).toBeTruthy();
    expect(
      screen.getByText(
        'O dashboard administrativo so pode ser acessado por contas admin no web.',
      ),
    ).toBeTruthy();
  });

  it('renders the admin receipts route registered in the dashboard navigation', async () => {
    arrangePricely(adminSession);

    await renderRoute('/dashboard/notas');

    expect(await screen.findByText('Notas fiscais processadas')).toBeTruthy();
  });

  it('renders the receipt audit deep link by receipt id', async () => {
    arrangePricely(adminSession);

    await renderRoute('/dashboard/nota/receipt-1');

    expect(await screen.findByText('Auditoria da nota fiscal')).toBeTruthy();
    expect(screen.getByText('Liberar processamento')).toBeTruthy();
  });

  it('renders a custom route error instead of the React Router default page', async () => {
    arrangePricely(adminSession);

    await renderRoute('/dashboard/rota-inexistente');

    expect(await screen.findByText('Pagina nao encontrada')).toBeTruthy();
    expect(screen.queryByText('Unexpected Application Error!')).toBeNull();
  });
});
