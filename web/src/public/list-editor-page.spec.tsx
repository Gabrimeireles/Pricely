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

import { ListEditorPage } from './list-editor-page';

const saveList = vi.fn();
const shareList = vi.fn();

const mockPricelyState = {
  accessToken: 'token',
  cityId: 'sao-paulo-sp',
  cities: [
    {
      id: 'sao-paulo-sp',
      name: 'Sao Paulo',
      stateCode: 'SP',
      activeStoreCount: 1,
      coverageStatus: 'live',
      regionLabel: '1 estabelecimentos ativos',
      status: 'supported',
      stores: [],
      neighborhoods: [],
    },
  ],
  lists: [] as Array<Record<string, unknown>>,
  preferredMode: 'global_multi',
  saveList,
  shareList,
  isAuthenticated: true,
  isBootstrapping: false,
};

vi.mock('@/app/pricely-context', () => ({
  usePricely: () => mockPricelyState,
}));

vi.mock('@/app/api', () => ({
  searchCatalogProducts: vi.fn(async () => [
    {
      id: 'catalog-1',
      slug: 'arroz-tipo-1-1kg',
      name: 'Arroz tipo 1 1kg',
      category: 'Mercearia',
      defaultUnit: 'un',
      imageUrl: null,
      productVariants: [
        {
          id: 'variant-1',
          displayName: 'Arroz Tipo 1 1kg',
          brandName: 'Camil',
          packageLabel: 'Pacote 1kg',
          imageUrl: 'https://example.com/arroz-camil.jpg',
        },
      ],
    },
  ]),
  fetchCatalogProductVariants: vi.fn(async () => [
    {
      id: 'variant-1',
      catalogProductId: 'catalog-1',
      slug: 'arroz-camil-1kg',
      displayName: 'Arroz Tipo 1 1kg',
      brandName: 'Camil',
      variantLabel: 'Tipo 1',
      packageLabel: 'Pacote 1kg',
      imageUrl: 'https://example.com/arroz-camil.jpg',
      isActive: true,
    },
  ]),
  fetchSharedShoppingList: vi.fn(),
  requestMissingProduct: vi.fn(),
  mapShoppingList: vi.fn((list) => ({
    id: list.id,
    name: list.name,
    cityId: list.preferredRegionId ?? '',
    lastMode: list.lastMode,
    updatedAt: list.updatedAt,
    expectedSavings: list.latestEstimatedSavings ?? 0,
    shareToken: list.shareToken,
    shareUrl: list.shareToken
      ? `http://localhost:3000/compartilhar/listas/${list.shareToken}`
      : undefined,
    items: [],
  })),
}));

describe('ListEditorPage', () => {
  beforeEach(() => {
    saveList.mockReset();
    shareList.mockReset();
    saveList.mockResolvedValue({ id: 'list-1' });
    shareList.mockResolvedValue({
      id: 'list-1',
      shareUrl: 'http://localhost:3000/compartilhar/listas/token-1',
    });
    mockPricelyState.lists = [];
  });

  afterEach(() => {
    vi.clearAllMocks();
    cleanup();
  });

  it('lets the user search a product and add it with the default variant rule', async () => {
    render(
      <MemoryRouter initialEntries={['/listas/nova']}>
        <Routes>
          <Route path="/listas/:listId" element={<ListEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Nova lista' })).toBeTruthy();
    expect(screen.getByText('Buscar produtos')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Nome da lista'), {
      target: { value: 'Compra mensal' },
    });
    fireEvent.change(screen.getByPlaceholderText('Ex.: leite integral'), {
      target: { value: 'Arroz' },
    });

    const addButton = await screen.findByRole('button', { name: '+ Adicionar' });
    const searchImage = screen.getByAltText('Arroz tipo 1 1kg') as HTMLImageElement;
    expect(searchImage.src).toContain('https://example.com/arroz-camil.jpg');

    fireEvent.click(addButton);

    await waitFor(() => expect(screen.getByText('Qualquer variante')).toBeTruthy());
    expect(screen.getByText('Itens da lista (1)')).toBeTruthy();
  });

  it('keeps the search results available after adding the first item', async () => {
    render(
      <MemoryRouter initialEntries={['/listas/nova']}>
        <Routes>
          <Route path="/listas/:listId" element={<ListEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: '+ Adicionar' }));

    await waitFor(() => expect(screen.getByText('Itens da lista (1)')).toBeTruthy());
    expect(screen.getByRole('button', { name: '+ Adicionar' })).toBeTruthy();
  });

  it('shows the selected exact variant image in the brand configuration dialog', async () => {
    render(
      <MemoryRouter initialEntries={['/listas/nova']}>
        <Routes>
          <Route path="/listas/:listId" element={<ListEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Config' }));
    await screen.findByText('Configurar marca');
    fireEvent.change(screen.getByDisplayValue('Qualquer variante'), {
      target: { value: 'exact' },
    });
    fireEvent.change(await screen.findByDisplayValue('Selecione a variante'), {
      target: { value: 'variant-1' },
    });

    const variantImage = await screen.findByAltText('Arroz Tipo 1 1kg');
    expect((variantImage as HTMLImageElement).src).toContain('https://example.com/arroz-camil.jpg');
    expect(screen.getByText('Variante selecionada')).toBeTruthy();
  });

  it('marks existing list items that require an exact variant', async () => {
    mockPricelyState.lists = [
      {
        id: 'list-1',
        name: 'Compra mensal',
        cityId: 'sao-paulo-sp',
        lastMode: 'global_multi',
        items: [
          {
            id: 'item-1',
            name: 'Camil · Arroz Tipo 1 1kg',
            catalogProductId: 'catalog-1',
            lockedProductVariantId: 'variant-1',
            brandPreferenceMode: 'exact',
            preferredBrandNames: [],
            imageUrl: 'https://example.com/arroz-camil.jpg',
            quantity: 1,
            unitLabel: 'un',
            purchaseStatus: 'pending',
          },
        ],
      },
    ];

    render(
      <MemoryRouter initialEntries={['/listas/list-1']}>
        <Routes>
          <Route path="/listas/:listId" element={<ListEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Camil · Arroz Tipo 1 1kg')).toBeTruthy();
    expect(screen.getByText('Variante exata')).toBeTruthy();
  });

  it('copies a public share link for an existing list', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    mockPricelyState.lists = [
      {
        id: 'list-1',
        name: 'Compra mensal',
        cityId: 'sao-paulo-sp',
        lastMode: 'global_multi',
        items: [
          {
            id: 'item-1',
            name: 'Arroz tipo 1 1kg',
            quantity: 1,
            unitLabel: 'un',
            purchaseStatus: 'pending',
          },
        ],
      },
    ];

    render(
      <MemoryRouter initialEntries={['/listas/list-1']}>
        <Routes>
          <Route path="/listas/:listId" element={<ListEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Compartilhar' }));

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith('http://localhost:3000/compartilhar/listas/token-1'),
    );
  });
});
