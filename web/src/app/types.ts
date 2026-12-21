export type OptimizationModeId =
  | 'local'
  | 'global_unique'
  | 'global_full'
  | 'local_unique'
  | 'local_multi'
  | 'global_multi';

export type FreshnessLevel = 'fresh' | 'aging' | 'stale';
export type ConfidenceLevel = 'alta' | 'media' | 'baixa';

export interface SupportedCity {
  id: string;
  regionId?: string;
  name: string;
  stateCode: string;
  activeStoreCount: number;
  coverageStatus: 'live' | 'collecting_data';
  regionLabel: string;
  status: 'supported' | 'pilot' | 'soon';
  stores: Array<{
    id?: string;
    name: string;
    brandName?: string;
    neighborhood?: string;
    offerCount?: number;
  }>;
  neighborhoods: string[];
}

export interface ShoppingListItem {
  id: string;
  name: string;
  catalogProductId?: string;
  lockedProductVariantId?: string;
  optimizedProductVariantId?: string;
  optimizedFromBrandPreferenceMode?: 'any' | 'preferred' | 'exact';
  optimizedAt?: string;
  brandPreferenceMode?: 'any' | 'preferred' | 'exact';
  preferredBrandNames?: string[];
  imageUrl?: string;
  quantity: number;
  unitLabel: string;
  note?: string;
  purchaseStatus?: 'pending' | 'purchased';
  status: 'resolved' | 'partial' | 'missing';
}

export interface ShoppingList {
  id: string;
  name: string;
  cityId: string;
  lastMode: OptimizationModeId;
  updatedAt: string;
  expectedSavings: number;
  latestOptimizationStatus?: 'queued' | 'running' | 'completed' | 'failed';
  shareToken?: string;
  sharedAt?: string;
  shareUrl?: string;
  completedAt?: string;
  paidTotal?: number;
  items: ShoppingListItem[];
}

export interface ProfileSnapshot {
  totalEstimatedSavings: number;
  listsCreated: number;
  receiptsShared: number;
  invalidPromotionReports: number;
  entitlementPlan: 'free' | 'premium';
  entitlementStatus:
    | 'active'
    | 'trialing'
    | 'past_due'
    | 'cancelled'
    | 'expired';
  availableOptimizationTokens: number;
  monthlyFreeOptimizationTokens: number;
  billingEnabled: boolean;
  checkoutEnabled: boolean;
}
