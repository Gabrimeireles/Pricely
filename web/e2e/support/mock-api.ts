import type { Page, Route } from '@playwright/test';

import type {
  AdminMetricsResponse,
  AdminPublicSearchMetricsResponse,
  AdminQueueHealthResponse,
  OptimizationResultApiResponse,
  RegionOffersApiResponse,
  UserLocationPreferenceResponse,
} from '@/app/api';

export const region = {
  id: 'region-sp',
  slug: 'sao-paulo-sp',
  name: 'Sao Paulo',
  stateCode: 'SP',
  implantationStatus: 'active',
  activeEstablishmentCount: 3,
  offerCoverageStatus: 'live',
};

const profileStats = {
  totalEstimatedSavings: 18.5,
  shoppingListsCount: 1,
  completedOptimizationRuns: 1,
  contributionsCount: 0,
  receiptSubmissionsCount: 0,
  offerReportsCount: 0,
};

const entitlement = {
  plan: 'free',
  status: 'active',
  availableOptimizationTokens: 2,
  monthlyFreeOptimizationTokens: 2,
  billingEnabled: false,
  checkoutEnabled: false,
};

export const customerUser = {
  id: 'user-1',
  email: 'cliente@pricely.test',
  displayName: 'Cliente Pricely',
  role: 'customer',
  preferredRegionSlug: region.slug,
  profileStats,
  entitlement,
};

export const adminUser = { ...customerUser, id: 'admin-1', email: 'admin@pricely.test', displayName: 'Admin Pricely', role: 'admin' };

export const defaultLocation = {
  id: 'loc-1',
  regionId: region.id,
  regionSlug: region.slug,
  regionName: region.name,
  label: 'Casa',
  latitude: -23.58,
  longitude: -46.63,
  postalCode: null,
  coverageRadiusKm: 5,
  activeEstablishmentCount: 3,
  isDefault: true,
  locationSource: 'browser_geolocation',
  createdAt: '2026-05-01T10:00:00.000Z',
  updatedAt: '2026-05-01T10:00:00.000Z',
} satisfies UserLocationPreferenceResponse;

export function savedList() {
  return {
    id: 'list-1',
    name: 'Compra mensal',
    preferredRegionId: region.slug,
    status: 'ready',
    lastMode: 'global_multi',
    latestEstimatedSavings: 18.5,
    latestOptimizationStatus: 'completed',
    latestOptimizedAt: '2026-05-05T10:00:00.000Z',
    createdAt: '2026-05-05T09:00:00.000Z',
    updatedAt: '2026-05-05T10:00:00.000Z',
    items: [
      {
        id: 'item-1',
        requestedName: 'Arroz tipo 1 5kg',
        catalogProductId: 'catalog-1',
        brandPreferenceMode: 'any',
        preferredBrandNames: [],
        imageUrl: null,
        quantity: 2,
        unitLabel: 'un',
        purchaseStatus: 'pending',
        resolutionStatus: 'matched',
      },
    ],
  };
}

export const optimizationResult = {
  id: 'run-1',
  shoppingListId: 'list-1',
  mode: 'global_multi',
  status: 'completed',
  coverageStatus: 'complete',
  estimatedSavings: 18.5,
  totalEstimatedCost: 43.8,
  createdAt: '2026-05-05T10:00:00.000Z',
  completedAt: '2026-05-05T10:01:00.000Z',
  selections: [
    {
      shoppingListItemId: 'item-1',
      shoppingListItemName: 'Arroz tipo 1 5kg',
      selectedVariantName: 'Arroz Camil tipo 1 5kg',
      establishmentName: 'Unidade Vila Mariana',
      establishmentNeighborhood: 'Vila Mariana',
      distanceKm: 1.2,
      estimatedCost: 43.8,
      priceAmount: 21.9,
      selectionStatus: 'selected',
    },
  ],
} satisfies OptimizationResultApiResponse;

export const offer = {
  id: 'offer-1',
  catalogProductId: 'catalog-1',
  productVariantId: 'variant-1',
  productName: 'Arroz Camil',
  displayName: 'Arroz Camil tipo 1 5kg',
  packageLabel: '5 kg',
  priceAmount: 21.9,
  savingsVsComparison: 2.1,
  confidenceLevel: 'high' as const,
  category: 'Grãos',
  storeName: 'Unidade Vila Mariana',
  neighborhood: 'Vila Mariana',
  sourceLabel: 'Nota fiscal',
  observedAt: '2026-06-01T10:00:00.000Z',
};

const offersResponse = {
  region,
  activeEstablishmentCount: 3,
  offerCoverageStatus: 'live',
  offers: [offer],
  pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1, hasPreviousPage: false, hasNextPage: false },
  filters: { stores: ['Unidade Vila Mariana'], categories: ['Grãos'] },
} satisfies RegionOffersApiResponse;

export const adminMetrics = {
  activeUsers: 12,
  shoppingListsCount: 30,
  optimizationRunsCount: 44,
  activeRegions: 1,
  activeEstablishments: 3,
  activeOffers: 137,
  productCount: 80,
  queuedJobs: 2,
  globalEstimatedSavings: 512.4,
} satisfies AdminMetricsResponse;

const queueHealth = {
  queuedJobs: 2,
  runningJobs: 0,
  failedJobs: 0,
  completedJobs: 40,
  jobsByStatus: { queued: 2, completed: 40 },
  queues: ['optimization'],
  recentFailures: [],
} satisfies AdminQueueHealthResponse;

const publicSearchMetrics = {
  windowSize: 500,
  retentionDays: 7,
  sampleCount: 0,
  volume: { last24Hours: 0, last7Days: 0 },
  p50Ms: null,
  p95Ms: null,
  maxMs: null,
  p95TargetMs: 300,
  strategyCounts: { candidate: 0, broadFallback: 0 },
  fallbackRate: 0,
  timeline: [],
  pgTrgmEvaluation: { minimumSamples: 100, recommended: false, reason: 'insufficient_samples' },
  alert: { status: 'healthy', observedP95Ms: null, targetP95Ms: 300, sampleCount: 0, triggeredAt: null, lastNotifiedAt: null },
  lastRecordedAt: null,
} satisfies AdminPublicSearchMetricsResponse;

type Handler = (request: { method: string; path: string; body: unknown }) => unknown | undefined;

export type MockApi = {
  calls: Array<{ method: string; path: string; body: unknown }>;
  lists: ReturnType<typeof savedList>[];
};

/**
 * API fake em memória para os e2e: sessão por cookie de refresh simulado, listas mutáveis
 * e um handler extra por teste. Rota não mockada falha o teste (status 501) em vez de ir à rede.
 */
export async function mockApi(
  page: Page,
  options: { user?: typeof customerUser; signedIn?: boolean; locations?: unknown[]; extra?: Handler } = {},
): Promise<MockApi> {
  const user = options.user ?? customerUser;
  let sessionToken: string | null = options.signedIn ? 'session-token' : null;
  const state: MockApi = { calls: [], lists: [savedList()] };

  await page.route('http://localhost:3000/**', async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    const body = request.postDataJSON() as unknown;
    state.calls.push({ method, path, body });

    const json = (payload: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(payload) });

    const custom = options.extra?.({ method, path, body });
    if (custom !== undefined) return json(custom);

    if (method === 'POST' && path === '/auth/login') {
      sessionToken = 'session-token';
      return json({ accessToken: sessionToken, accessTokenExpiresInSeconds: 900, user });
    }
    if (method === 'POST' && path === '/auth/refresh') {
      return sessionToken
        ? json({ accessToken: sessionToken, accessTokenExpiresInSeconds: 900, user })
        : json({ message: 'Unauthorized' }, 401);
    }
    if (method === 'POST' && path === '/auth/logout') {
      sessionToken = null;
      return json({ status: 'ok' });
    }
    if (path === '/auth/me') return json(user);
    if (path === '/regions') return json([region]);
    if (method === 'GET' && path === '/locations') return json(options.locations ?? [defaultLocation]);
    if (method === 'POST' && path === '/locations/coverage-preview') {
      return json({ regionId: region.id, coverageRadiusKm: 5, activeEstablishmentCount: 0, fallbackUsed: false, establishments: [] });
    }
    if (method === 'GET' && path === '/notifications') return json([]);
    if (method === 'GET' && path === '/notification-preferences') {
      return json({ inAppEnabled: true, priceDropsEnabled: true, receiptOutcomesEnabled: true, optimizationReadyEnabled: true });
    }
    if (method === 'GET' && path === '/shopping-lists') return json(state.lists);
    if (method === 'GET' && /^\/shopping-lists\/[^/]+\/optimizations\/latest$/.test(path)) return json(optimizationResult);
    const purchase = path.match(/^\/shopping-lists\/([^/]+)\/items\/([^/]+)\/purchase-status$/);
    if (method === 'PATCH' && purchase) {
      const status = (body as { purchaseStatus: string }).purchaseStatus;
      const list = state.lists.find((l) => l.id === purchase[1]);
      const item = list?.items.find((i) => i.id === purchase[2]);
      if (!list || !item) return json({ message: 'Not found' }, 404);
      item.purchaseStatus = status;
      return json(list);
    }
    if (/^\/regions\/[^/]+\/offers/.test(path)) return json(offersResponse);
    if (path === '/admin/metrics') return json(adminMetrics);
    if (path === '/admin/queue-health') return json(queueHealth);
    if (path === '/admin/metrics/public-search') return json(publicSearchMetrics);

    return json({ message: `e2e: rota não mockada ${method} ${path}` }, 501);
  });

  return state;
}

export async function signIn(page: Page, email = customerUser.email) {
  await page.goto('/entrar');
  await page.fill('#email', email);
  await page.fill('#password', 'senha-de-teste');
  await page.click('button[type="submit"]');
}
