// @vitest-environment jsdom

import type React from 'react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import {
  MemoryRouter,
} from 'react-router-dom';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { MonetaryPrivacyProvider } from '@/app/monetary-privacy-context';
import type { ProfileSnapshot } from '@/app/types';
import { TooltipProvider } from '@/components/ui/tooltip';
import { resetPricely } from '@/test/pricely-mock';

import { CitiesPage, ListsPage, ReceiptSubmissionPage } from './public-pages';

const fetchRegionOffers = vi.fn();
const fetchOfferDetail = vi.fn();
const fetchPublicImpact = vi.fn();
const requestCityInclusion = vi.fn();
const submitReceipt = vi.fn();

const setCityId = vi.fn();
vi.mock('@/app/pricely-context', () => import('@/test/pricely-mock'));

function arrangePricely({
  isAuthenticated = true,
  profileOverride = {},
  cityId = 'campinas-sp',
}: {
  cityId?: string;
  isAuthenticated?: boolean;
  profileOverride?: Partial<ProfileSnapshot>;
} = {}) {
  resetPricely({
    accessToken: 'token',
    cityId,
    setCityId,
    currentUser: isAuthenticated
      ? {
          id: 'user-1',
          email: 'cliente@pricely.local',
          displayName: 'Cliente',
          role: 'customer',
        }
      : null,
    isAuthenticated,
    isBootstrapping: false,
    profile: {
      listsCreated: 1,
      totalEstimatedSavings: 18.5,
      receiptsShared: 0,
      invalidPromotionReports: 0,
      entitlementPlan: 'free',
      entitlementStatus: 'active',
      availableOptimizationTokens: 1,
      monthlyFreeOptimizationTokens: 2,
      billingEnabled: false,
      checkoutEnabled: false,
      ...profileOverride,
    },
    lists: isAuthenticated
      ? [
          {
            id: 'list-1',
            name: 'Compra semanal',
            cityId: 'sao-paulo-sp',
            lastMode: 'global_multi',
            updatedAt: '2026-05-10T10:00:00.000Z',
            expectedSavings: 12.4,
            latestOptimizationStatus: 'completed',
            items: [
              {
                id: 'item-1',
                name: 'Arroz tipo 1 5kg',
                quantity: 1,
                unitLabel: 'un',
                purchaseStatus: 'pending',
                status: 'resolved',
                imageUrl: 'https://example.com/arroz.png',
                brandPreferenceMode: 'any',
                preferredBrandNames: [],
              },
            ],
          },
        ]
      : [],
    cities: [
      {
        id: 'campinas-sp',
        regionId: 'campinas-sp',
        name: 'Campinas',
        stateCode: 'SP',
        activeStoreCount: 0,
        coverageStatus: 'collecting_data',
        regionLabel: '0 estabelecimentos ativos',
        status: 'pilot',
        stores: [],
        neighborhoods: [],
      },
      {
        id: 'sao-paulo-sp',
        regionId: 'sao-paulo-sp',
        name: 'Sao Paulo',
        stateCode: 'SP',
        activeStoreCount: 2,
        coverageStatus: 'live',
        regionLabel: '2 estabelecimentos ativos',
        status: 'supported',
        stores: [
          {
            name: 'Unidade Vila Mariana',
            neighborhood: 'Vila Mariana',
            offerCount: 10,
          },
          {
            name: 'Unidade Pinheiros',
            neighborhood: 'Pinheiros',
            offerCount: 8,
          },
        ],
        neighborhoods: [],
      },
    ],
  });
}

vi.mock('@/app/api', async () => {
  const actual = await vi.importActual('@/app/api');
  return {
    ...actual,
    fetchRegionOffers: (...args: unknown[]) => fetchRegionOffers(...args),
    fetchOfferDetail: (...args: unknown[]) => fetchOfferDetail(...args),
    fetchPublicImpact: (...args: unknown[]) => fetchPublicImpact(...args),
    requestCityInclusion: (...args: unknown[]) => requestCityInclusion(...args),
    submitReceipt: (...args: unknown[]) => submitReceipt(...args),
  };
});

describe('public pages', () => {
  beforeAll(() => {
    globalThis.ResizeObserver ??= class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });

  beforeEach(() => {
    fetchRegionOffers.mockReset();
    fetchOfferDetail.mockReset();
    fetchPublicImpact.mockReset();
    fetchPublicImpact.mockResolvedValue({
      totalEstimatedSavings: 7.69,
      optimizedListsCount: 8,
    });
    requestCityInclusion.mockReset();
    submitReceipt.mockReset();
    setCityId.mockReset();
    arrangePricely();
  });

  afterEach(() => {
    vi.clearAllMocks();
    cleanup();
  });

  const renderPublicPage = (ui: React.ReactNode) =>
    render(
      <TooltipProvider>
        <MonetaryPrivacyProvider>
          <MemoryRouter>{ui}</MemoryRouter>
        </MonetaryPrivacyProvider>
      </TooltipProvider>,
    );

  it('renders zero-store and collecting-data messaging for supported cities', async () => {
    renderPublicPage(<CitiesPage />);

    expect(screen.getByText('Cidades suportadas')).toBeTruthy();
    expect(
      screen.getByText(
        (_, element) =>
          element?.getAttribute('data-slot') == 'card-title' &&
          element?.textContent?.includes('Campinas') == true &&
          element?.textContent?.includes('SP') == true,
      ),
    ).toBeTruthy();
    expect(screen.getAllByText(/Em ativa/).length).toBeGreaterThan(0);
    expect(screen.getByText('Piloto')).toBeTruthy();
    fireEvent.pointerMove(screen.getByText('Piloto'), {
      pointerType: 'mouse',
    });
    expect(
      await screen.findAllByText(/Cidade em piloto: parte dos dados/i),
    ).not.toHaveLength(0);
    expect(screen.getByText(/As ofertas aparecem/)).toBeTruthy();
    expect(screen.getByText('Unidade Vila Mariana')).toBeTruthy();
    expect(screen.getByText('Unidade Pinheiros')).toBeTruthy();
  });

  it('submits a public city inclusion request', async () => {
    requestCityInclusion.mockResolvedValue({
      id: 'request-1',
      cityName: 'Santos',
      stateCode: 'SP',
      status: 'requested',
      createdAt: '2026-05-10T10:00:00.000Z',
    });

    renderPublicPage(<CitiesPage />);

    fireEvent.change(screen.getByLabelText('Cidade'), {
      target: { value: 'Santos' },
    });
    fireEvent.change(screen.getByLabelText('UF'), {
      target: { value: 'sp' },
    });
    fireEvent.change(screen.getByLabelText('Contato'), {
      target: { value: 'cliente@pricely.local' },
    });
    fireEvent.click(screen.getByText('Solicitar'));

    await waitFor(() =>
      expect(requestCityInclusion).toHaveBeenCalledWith({
        cityName: 'Santos',
        stateCode: 'SP',
        contactEmail: 'cliente@pricely.local',
        message: undefined,
      }),
    );
    expect(screen.getByText('Pedido registrado')).toBeTruthy();
  });

  it('renders the shopper next action lane on lists', () => {
    renderPublicPage(<ListsPage />);

    expect(screen.getByText('Use o checklist no mercado')).toBeTruthy();
    expect(screen.getByText('Lista')).toBeTruthy();
    expect(screen.getByText('Otimização')).toBeTruthy();
    expect(screen.getAllByText('Checklist').length).toBeGreaterThan(0);
    expect(screen.getByText('Nota fiscal')).toBeTruthy();
    expect(screen.getAllByText('Abrir checklist').length).toBeGreaterThan(0);
  });

  it('mostra a contagem de lojas da cidade carregada da API, não a do mock local', () => {
    arrangePricely({ cityId: 'sao-paulo-sp' });
    renderPublicPage(<ListsPage />);

    expect(screen.getByText('2 lojas ativas')).toBeTruthy();
    expect(screen.queryByText(/estabelecimentos ativos/)).toBeNull();
  });

  it('renders premium entitlement copy without free-plan messaging', () => {
    arrangePricely({
      profileOverride: {
        entitlementPlan: 'premium',
        availableOptimizationTokens: 999,
        billingEnabled: false,
        checkoutEnabled: false,
      },
    });

    renderPublicPage(<ListsPage />);

    expect(screen.getAllByText('Premium ativo').length).toBeGreaterThan(0);
    expect(screen.getByText('Benefícios Premium')).toBeTruthy();
    expect(screen.getByText('Otimizações ilimitadas')).toBeTruthy();
    expect(
      screen.queryByText(/O plano gratuito inclui 2 listas otimizadas/),
    ).toBeNull();
    expect(screen.queryByText('Comprar Premium')).toBeNull();
  });

  it('submits a receipt and shows manual-release status', async () => {
    submitReceipt.mockResolvedValue({
      id: 'receipt-1',
      processingStatus: 'waiting_manual_release',
      rewardEligibilityStatus: 'eligible_pending',
      rewardPoints: 100,
      rewardOptimizationTokens: 1,
      rewardMessage:
        'Nota recebida: reward em processamento ate a liberacao e validacao.',
    });

    renderPublicPage(<ReceiptSubmissionPage />);

    fireEvent.change(screen.getByLabelText('Estabelecimento'), {
      target: { value: 'Mercado Centro' },
    });
    fireEvent.change(screen.getByLabelText('Produto'), {
      target: { value: 'Arroz tipo 1 5kg' },
    });
    fireEvent.change(screen.getByLabelText('Preço'), {
      target: { value: '21.9' },
    });
    fireEvent.click(screen.getByText('Enviar nota'));

    await waitFor(() =>
      expect(submitReceipt).toHaveBeenCalledWith('token', {
        storeName: 'Mercado Centro',
        storeCnpj: undefined,
        purchaseDate: undefined,
        qrCodeUrl: undefined,
        items: [
          {
            rawProductName: 'Arroz tipo 1 5kg',
            ean: undefined,
            quantity: 1,
            unitPrice: 21.9,
          },
        ],
      }),
    );
    expect(await screen.findByText('Nota recebida')).toBeTruthy();
    expect(
      screen.getAllByText(/aguardando liberação manual/).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText('Fila')).toBeTruthy();
    expect(screen.getByText('Reward')).toBeTruthy();
    expect(screen.getByText('Admin libera no dashboard')).toBeTruthy();
    expect(screen.getByText(/Reward previsto após validação/)).toBeTruthy();
  });

  it('shows granted receipt reward points and optimization credit', async () => {
    submitReceipt.mockResolvedValue({
      id: 'receipt-validated',
      processingStatus: 'completed',
      rewardEligibilityStatus: 'granted',
      rewardPoints: 100,
      rewardOptimizationTokens: 1,
      rewardMessage:
        'Nota validada: voce ganhou 100 pontos e 1 credito de otimizacao.',
    });

    renderPublicPage(<ReceiptSubmissionPage />);

    fireEvent.change(screen.getByLabelText('Estabelecimento'), {
      target: { value: 'Mercado Validado' },
    });
    fireEvent.change(screen.getByLabelText('Produto'), {
      target: { value: 'Cafe torrado' },
    });
    fireEvent.change(screen.getByLabelText('Preço'), {
      target: { value: '15.9' },
    });
    fireEvent.click(screen.getByText('Enviar nota'));

    await waitFor(() => expect(submitReceipt).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Validado e concedido')).toBeTruthy();
    expect(screen.getByText(/Reward validado/)).toBeTruthy();
    expect(screen.getAllByText(/100 pontos/).length).toBeGreaterThan(0);
    expect(screen.getByText(/1 crédito de otimização/)).toBeTruthy();
  });
});
