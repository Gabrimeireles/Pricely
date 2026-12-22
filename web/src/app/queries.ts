import { QueryCache, QueryClient, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';

import { fetchEmailDestination, fetchNotificationPreferences, fetchNotifications, fetchRegionOffers, previewLocationCoverage } from '@/app/api';
import type { CoveragePreviewResponse, RegionOffersApiResponse } from '@/app/api';
import { usePricely } from '@/app/pricely-context';
import type { Offer } from '@/app/shopper-data';
import type { StoreMapEstablishment } from '@/components/shopper/store-map';

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: { errorToast?: string; warnLabel?: string };
  }
}

export function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.meta?.errorToast) toast.error(query.meta.errorToast);
        else console.warn(query.meta?.warnLabel ?? `query ${JSON.stringify(query.queryKey)} falhou`, error);
      },
    }),
    defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
  });
}

function useActiveLocation() {
  const { cityId, cities, locationPreferences, accessToken } = usePricely();
  const activeCity = cities.find((c) => c.id === cityId) ?? cities[0];
  const activeLocation = locationPreferences.find((p) => p.isDefault && p.regionSlug === cityId) ?? null;
  return {
    accessToken,
    regionSlug: cityId ?? cities[0]?.id,
    regionId: activeCity ? activeCity.regionId ?? activeCity.id : undefined,
    latitude: activeLocation?.latitude ?? undefined,
    longitude: activeLocation?.longitude ?? undefined,
  };
}

export function useCoveragePreview({ radius, enabled = true, errorToast }: { radius: number; enabled?: boolean; errorToast?: string }) {
  const { accessToken, regionId, latitude, longitude } = useActiveLocation();
  const query = useQuery({
    queryKey: ['coverage-preview', regionId, latitude, longitude, radius],
    queryFn: () => {
      if (!accessToken || !regionId) throw new Error('prévia de cobertura sem sessão ou região');
      return previewLocationCoverage(accessToken, { regionId, latitude, longitude, coverageRadiusKm: radius });
    },
    enabled: enabled && Boolean(accessToken && regionId),
    meta: errorToast ? { errorToast } : { warnLabel: 'prévia de cobertura indisponível' },
    select: toCoverage,
  });
  return { storeCount: query.data?.storeCount, establishments: query.data?.establishments ?? NO_ESTABLISHMENTS, isLoading: query.isLoading };
}

const NO_ESTABLISHMENTS: StoreMapEstablishment[] = [];
const NO_OFFERS: Offer[] = [];
const NO_CATEGORIES: string[] = [];

function toCoverage(r: CoveragePreviewResponse) {
  return {
    storeCount: r.activeEstablishmentCount,
    establishments: r.establishments.map((e): StoreMapEstablishment => ({
      id: e.id,
      brandName: e.brandName,
      unitName: e.unitName,
      neighborhood: e.neighborhood,
      distanceKm: e.distanceKm,
      latitude: e.latitude,
      longitude: e.longitude,
    })),
  };
}

function priceStr(n: number) {
  return `R$ ${n.toFixed(2).replace('.', ',')}`;
}

export function useRegionOffers({
  pageSize,
  radius,
  useLocation,
  category,
  errorToast,
}: {
  pageSize: number;
  radius: number;
  useLocation: boolean;
  category?: string;
  errorToast?: string;
}) {
  const { regionSlug, latitude, longitude } = useActiveLocation();
  const located = useLocation && latitude !== undefined && longitude !== undefined;
  const params = {
    pageSize,
    category,
    latitude: located ? latitude : undefined,
    longitude: located ? longitude : undefined,
    coverageRadiusKm: located ? radius : undefined,
  };
  const query = useQuery({
    queryKey: ['region-offers', regionSlug, params],
    queryFn: () => {
      if (!regionSlug) throw new Error('ofertas sem região');
      return fetchRegionOffers(regionSlug, params);
    },
    enabled: Boolean(regionSlug),
    meta: errorToast ? { errorToast } : { warnLabel: 'ofertas indisponíveis' },
    select: toOffers,
  });
  return {
    offers: query.data?.offers ?? NO_OFFERS,
    categories: query.data?.categories ?? NO_CATEGORIES,
    isLoading: query.isLoading,
    hasCoords: latitude !== undefined && longitude !== undefined,
  };
}

function toOffers(r: RegionOffersApiResponse) {
  const offers = r.offers.map((o): Offer => ({
    id: o.id,
    title: o.displayName,
    pack: o.packageLabel,
    image: o.imageUrl ?? '',
    store: o.storeName,
    distance: o.neighborhood ?? '—',
    price: priceStr(o.priceAmount),
    save: o.savingsVsComparison != null ? priceStr(o.savingsVsComparison) : '',
    trust: o.confidenceLevel,
    score: o.confidenceLevel === 'high' ? 95 : o.confidenceLevel === 'medium' ? 75 : 50,
    category: o.category,
  }));
  return { offers, categories: r.filters?.categories ?? NO_CATEGORIES };
}

export const notificationsKey = (accessToken: string | null) => ['notifications', accessToken] as const;

export function useNotifications() {
  const { accessToken } = usePricely();
  return useQuery({
    queryKey: notificationsKey(accessToken),
    queryFn: () => {
      if (!accessToken) throw new Error('notificações sem sessão');
      return fetchNotifications(accessToken);
    },
    enabled: Boolean(accessToken),
    meta: { warnLabel: 'notificações: falha ao carregar' },
  }).data ?? [];
}

export const notificationPreferencesKey = (accessToken: string | null) => ['notification-preferences', accessToken] as const;

export function useNotificationPreferencesQuery(enabled: boolean) {
  const { accessToken } = usePricely();
  return useQuery({
    queryKey: notificationPreferencesKey(accessToken),
    queryFn: () => {
      if (!accessToken) throw new Error('preferências sem sessão');
      return fetchNotificationPreferences(accessToken);
    },
    enabled: enabled && Boolean(accessToken),
    meta: { warnLabel: 'preferências de notificação: falha ao carregar' },
  });
}

export const emailDestinationKey = (accessToken: string | null) => ['email-destination', accessToken] as const;

export function useEmailDestinationQuery() {
  const { accessToken } = usePricely();
  return useQuery({
    queryKey: emailDestinationKey(accessToken),
    queryFn: () => {
      if (!accessToken) throw new Error('destino de e-mail sem sessão');
      return fetchEmailDestination(accessToken);
    },
    enabled: Boolean(accessToken),
    meta: { warnLabel: 'e-mail de notificações: falha ao carregar' },
  });
}
