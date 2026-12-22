// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MonetaryPrivacyProvider } from '@/app/monetary-privacy-context';
import type { ShoppingList } from '@/app/types';
import { resetPricely } from '@/test/pricely-mock';
import { TestQueryProvider } from '@/test/query-client';

import { ChecklistPage } from './public-pages';

const updateListItemPurchaseStatus = vi.fn();
const completeListCheckout = vi.fn();
const loadLatestOptimization = vi.fn();
const reportListItemPriceMismatch = vi.fn();
vi.mock('@/app/pricely-context', () => import('@/test/pricely-mock'));

const baseList: ShoppingList = {
  id: 'list-1',
  name: 'Compra do mes',
  cityId: 'sao-paulo-sp',
  lastMode: 'global_multi',
  updatedAt: '2026-04-28T12:00:00.000Z',
  expectedSavings: 0,
  items: [
    {
      id: 'item-1',
      name: 'Arroz tipo 1 1kg',
      quantity: 1,
      unitLabel: 'un',
      purchaseStatus: 'pending',
      status: 'resolved',
      imageUrl: 'https://example.com/arroz.png',
      brandPreferenceMode: 'exact',
      preferredBrandNames: [],
    },
  ],
};

function arrangePricely(listOverride: Partial<ShoppingList> = {}) {
  resetPricely({
    isAuthenticated: true,
    isBootstrapping: false,
    lists: [{ ...baseList, ...listOverride }],
    updateListItemPurchaseStatus,
    completeListCheckout,
    loadLatestOptimization,
    optimizationResults: {
      'list-1': {
        id: 'optimization-1',
        shoppingListId: 'list-1',
        mode: 'global_multi',
        status: 'completed',
        coverageStatus: 'complete',
        createdAt: '2026-04-28T12:00:00.000Z',
        selections: [
          {
            shoppingListItemId: 'item-1',
            shoppingListItemName: 'Arroz tipo 1 1kg',
            selectedVariantName: 'Arroz Camil 1kg',
            priceAmount: 21.9,
            selectionStatus: 'selected',
          },
        ],
      },
    },
    reportListItemPriceMismatch,
  });
}

function renderChecklistPage() {
  return render(
    <TestQueryProvider>
      <MonetaryPrivacyProvider>
        <MemoryRouter initialEntries={['/listas/list-1/checklist']}>
          <Routes>
            <Route path="/listas/:listId/checklist" element={<ChecklistPage />} />
          </Routes>
        </MemoryRouter>
      </MonetaryPrivacyProvider>
    </TestQueryProvider>,
  );
}

describe('ChecklistPage', () => {
  beforeEach(() => {
    arrangePricely();
    updateListItemPurchaseStatus.mockReset();
    updateListItemPurchaseStatus.mockResolvedValue({});
    completeListCheckout.mockReset();
    completeListCheckout.mockResolvedValue({});
    loadLatestOptimization.mockReset();
    loadLatestOptimization.mockResolvedValue(null);
    reportListItemPriceMismatch.mockReset();
    reportListItemPriceMismatch.mockResolvedValue({});
  });

  afterEach(() => {
    vi.clearAllMocks();
    cleanup();
  });

  it('renders checklist items and syncs purchased state', async () => {
    renderChecklistPage();

    expect(
      screen.getByRole('heading', { name: 'Checklist de compras' }),
    ).toBeTruthy();
    expect(screen.getByText('Plano de compras')).toBeTruthy();
    expect(screen.getByText('Arroz tipo 1 1kg')).toBeTruthy();
    expect(screen.getByText('0 de 1')).toBeTruthy();
    expect(screen.getByText('Arroz Camil 1kg')).toBeTruthy();
    expect(document.body.textContent).toMatch(/R\$\s*21,90/);
    expect(screen.getByText('Resumo da compra')).toBeTruthy();

    fireEvent.click(screen.getByRole('checkbox'));

    await waitFor(() =>
      expect(updateListItemPurchaseStatus).toHaveBeenCalledWith(
        'list-1',
        'item-1',
        'purchased',
      ),
    );
  });

  it('submits a price mismatch report from the checklist item', async () => {
    renderChecklistPage();

    fireEvent.click(screen.getAllByText('Reportar preço')[0]);
    fireEvent.change(
      screen.getByPlaceholderText(
        'Ex.: etiqueta mostrava outro valor ou item indisponível',
      ),
      {
        target: { value: 'Etiqueta mostrava outro preço' },
      },
    );
    fireEvent.click(screen.getByText('Enviar reporte'));

    await waitFor(() =>
      expect(reportListItemPriceMismatch).toHaveBeenCalledWith(
        'list-1',
        'item-1',
        {
          expectedPrice: 21.9,
          reportedPrice: 21.9,
          reason: 'Etiqueta mostrava outro preço',
        },
      ),
    );
  });

  it('shows receipt handoff states after the list is completed', () => {
    arrangePricely({
      completedAt: '2026-05-14T12:00:00.000Z',
      paidTotal: 98.7,
      items: [
        {
          id: 'item-1',
          name: 'Arroz tipo 1 1kg',
          quantity: 1,
          unitLabel: 'un',
          purchaseStatus: 'purchased',
          status: 'resolved',
          imageUrl: 'https://example.com/arroz.png',
          brandPreferenceMode: 'exact',
          preferredBrandNames: [],
        },
      ],
    });

    renderChecklistPage();

    expect(screen.getByText('Compra concluída')).toBeTruthy();
    expect(screen.getByText('Envio recebido')).toBeTruthy();
    expect(screen.getByText('Reward em processamento')).toBeTruthy();
    expect(
      screen.getByText('Reward validado após nota confiável'),
    ).toBeTruthy();
    expect(screen.getAllByText('Enviar nota fiscal').length).toBeGreaterThan(0);
  });
});
