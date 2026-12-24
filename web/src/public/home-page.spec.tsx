// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetPricely } from '@/test/pricely-mock';

import { HomePage } from './home-page';

vi.mock('@/app/pricely-context', () => import('@/test/pricely-mock'));
vi.mock('./shopper-shell', () => ({
  useLocationCtx: () => ({ city: { stores: 3 }, radius: 5, openCoverage: vi.fn() }),
}));
vi.mock('@/app/queries', () => ({
  useRegionOffers: () => ({ offers: [] }),
  useCoveragePreview: () => ({ establishments: [], storeCount: 3 }),
}));
vi.mock('@/components/shopper/store-map', () => ({ StoreMap: () => null }));

function renderHome() {
  return render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
}

describe('HomePage', () => {
  beforeEach(() => {
    resetPricely({ lists: [], cityId: 'sp', locationPreferences: [] });
  });
  afterEach(cleanup);

  it('não exibe o rail "Ações rápidas"', () => {
    renderHome();
    expect(screen.queryByText('Ações rápidas')).toBeNull();
  });

  it('sem lista ativa, não renderiza cards de estatística com "—"', () => {
    renderHome();
    expect(screen.queryByText('—')).toBeNull();
    expect(screen.queryByText('Itens na lista')).toBeNull();
    expect(screen.queryByText('Lojas no raio')).toBeNull();
    expect(screen.getByText(/lojas? em até 5 km/)).toBeTruthy();
  });

  it('usa o título "Lojas perto de você"', () => {
    renderHome();
    expect(screen.getByText('Lojas perto de você')).toBeTruthy();
    expect(screen.queryByText('Cobertura local')).toBeNull();
    expect(screen.getByText('Até 5 km')).toBeTruthy();
  });
});
