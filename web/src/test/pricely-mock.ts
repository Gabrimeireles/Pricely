import type { ReactNode } from 'react';
import { vi } from 'vitest';

import type { PricelyContextValue } from '@/app/pricely-context';
import { profileSnapshot, supportedCities } from '@/app/mock-data';

// Mock único e completo do contexto: quando PricelyContextValue ganha um campo, este arquivo
// para de compilar (npm run build roda tsc) em vez de cada spec quebrar em runtime com undefined.
// Uso no spec: vi.mock('@/app/pricely-context', () => import('@/test/pricely-mock'));
//              beforeEach(() => resetPricely({ lists: [...] }));
const rejectNotMocked = (name: string) => () =>
  Promise.reject(new Error(`${name} não mockado: passe um vi.fn em resetPricely({ ${name} })`));

function createPricelyState(): PricelyContextValue {
  return {
    accessToken: 'tok',
    cityId: 'sao-paulo-sp',
    setCityId: vi.fn(async () => {}),
    cities: supportedCities,
    locationPreferencesLoaded: true,
    lists: [],
    selectedListId: '',
    setSelectedListId: vi.fn(),
    profile: profileSnapshot,
    preferredMode: 'global_multi',
    setPreferredMode: vi.fn(),
    locationPreferences: [],
    currentUser: null,
    isAuthenticated: true,
    isBootstrapping: false,
    signIn: vi.fn(async () => {}),
    signUp: vi.fn(async () => {}),
    signOut: vi.fn(),
    saveList: vi.fn(rejectNotMocked('saveList')),
    shareList: vi.fn(rejectNotMocked('shareList')),
    optimizationResults: {},
    updateListItemPurchaseStatus: vi.fn(rejectNotMocked('updateListItemPurchaseStatus')),
    completeListCheckout: vi.fn(rejectNotMocked('completeListCheckout')),
    reportListItemPriceMismatch: vi.fn(async () => {}),
    runOptimization: vi.fn(rejectNotMocked('runOptimization')),
    saveBrowserLocation: vi.fn(rejectNotMocked('saveBrowserLocation')),
    savePostalCodeLocation: vi.fn(rejectNotMocked('savePostalCodeLocation')),
    previewLocationCoverage: vi.fn(rejectNotMocked('previewLocationCoverage')),
    loadLatestOptimization: vi.fn(async () => null),
  };
}

export const pricely: PricelyContextValue = createPricelyState();

export function resetPricely(overrides: Partial<PricelyContextValue> = {}) {
  Object.assign(pricely, createPricelyState(), overrides);
}

export const usePricely = () => pricely;
export const PricelyProvider = ({ children }: { children: ReactNode }) => children;
