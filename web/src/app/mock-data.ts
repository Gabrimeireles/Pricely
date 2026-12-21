import type {
  OptimizationModeId,
  ProfileSnapshot,
  SupportedCity,
} from './types';

export const optimizationModes: Array<{
  id: OptimizationModeId;
  label: string;
  description: string;
}> = [
  {
    id: 'local_unique',
    label: 'Uma loja perto de mim',
    description:
      'Usa uma loja elegivel dentro do raio local quando houver localizacao.',
  },
  {
    id: 'local_multi',
    label: 'Menor preco perto de mim',
    description:
      'Escolhe item a item entre lojas dentro do raio local configurado.',
  },
  {
    id: 'global_multi',
    label: 'Menor total na cidade',
    description: 'Menor custo total, mesmo dividindo a compra em varias lojas.',
  },
];

export const supportedCities: SupportedCity[] = [
  {
    id: 'sao-paulo-sp',
    regionId: 'sao-paulo-sp',
    name: 'São Paulo',
    stateCode: 'SP',
    activeStoreCount: 3,
    coverageStatus: 'live',
    regionLabel: 'Capital expandida',
    status: 'supported',
    stores: [
      { name: 'Atacadão Butantã', neighborhood: 'Butantã', offerCount: 18 },
      { name: 'Assaí Jaguaré', neighborhood: 'Jaguaré', offerCount: 14 },
      {
        name: 'Carrefour Pinheiros',
        neighborhood: 'Pinheiros',
        offerCount: 12,
      },
    ],
    neighborhoods: ['Butantã', 'Pinheiros', 'Jaguaré'],
  },
  {
    id: 'campinas-sp',
    regionId: 'campinas-sp',
    name: 'Campinas',
    stateCode: 'SP',
    activeStoreCount: 2,
    coverageStatus: 'live',
    regionLabel: 'Metropolitana',
    status: 'supported',
    stores: [
      { name: 'Pague Menos Centro', neighborhood: 'Centro', offerCount: 8 },
      { name: 'Savegnago Taquaral', neighborhood: 'Taquaral', offerCount: 6 },
    ],
    neighborhoods: ['Centro', 'Taquaral'],
  },
  {
    id: 'belo-horizonte-mg',
    regionId: 'belo-horizonte-mg',
    name: 'Belo Horizonte',
    stateCode: 'MG',
    activeStoreCount: 1,
    coverageStatus: 'collecting_data',
    regionLabel: 'Piloto assistido',
    status: 'pilot',
    stores: [
      { name: 'Supernosso Savassi', neighborhood: 'Savassi', offerCount: 0 },
      { name: 'EPA Centro', neighborhood: 'Centro', offerCount: 0 },
    ],
    neighborhoods: ['Savassi', 'Centro'],
  },
  {
    id: 'curitiba-pr',
    regionId: 'curitiba-pr',
    name: 'Curitiba',
    stateCode: 'PR',
    activeStoreCount: 0,
    coverageStatus: 'collecting_data',
    regionLabel: 'Em preparação',
    status: 'soon',
    stores: [],
    neighborhoods: ['Água Verde'],
  },
];

export const profileSnapshot: ProfileSnapshot = {
  totalEstimatedSavings: 427.3,
  listsCreated: 18,
  receiptsShared: 34,
  invalidPromotionReports: 5,
  entitlementPlan: 'free',
  entitlementStatus: 'active',
  availableOptimizationTokens: 2,
  monthlyFreeOptimizationTokens: 2,
  billingEnabled: false,
  checkoutEnabled: false,
};

export function getCityById(cityId: string) {
  return (
    supportedCities.find((city) => city.id === cityId) ?? supportedCities[0]
  );
}
