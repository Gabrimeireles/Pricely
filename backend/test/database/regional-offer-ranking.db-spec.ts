import { randomUUID } from 'node:crypto';

import { Logger } from '@nestjs/common';

import { PrismaService } from '../../src/persistence/prisma.service';
import { PublicPricingService } from '../../src/pricing/application/public-pricing.service';
import {
  PrismaRegionalOfferRanking,
  type RegionalOfferFilter,
  type RegionalOfferRankingResult,
  SqlRegionalOfferRanking,
} from '../../src/pricing/application/regional-offer-ranking';

// Roda contra o Postgres de DATABASE_URL (npm run test:db). O ranking em SQL tem de dar
// exatamente o resultado da implementação em Prisma, que é a referência.
jest.setTimeout(60_000);

const prisma = new PrismaService();
const sql = new SqlRegionalOfferRanking(prisma);
const reference = new PrismaRegionalOfferRanking(prisma);
const tag = `parity-${randomUUID().slice(0, 8)}`;
const regionId = randomUUID();
const otherRegionId = randomUUID();
const storeIds: string[] = [];
const productIds: string[] = [];
const variantIds: string[] = [];
const offerIds: string[] = [];

// Pseudoaleatório determinístico: o cenário é o mesmo em toda execução.
let seed = 42;
const random = () => {
  seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
  return seed / 2_147_483_648;
};

beforeAll(async () => {
  jest.spyOn(Logger.prototype, 'log').mockImplementation();
  jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  await prisma.region.createMany({
    data: [
      {
        id: regionId,
        slug: `${tag}-a`,
        name: 'Paridade A',
        stateCode: 'SP',
        implantationStatus: 'active',
      },
      {
        id: otherRegionId,
        slug: `${tag}-b`,
        name: 'Paridade B',
        stateCode: 'SP',
        implantationStatus: 'active',
      },
    ],
  });
  const storeNames = [
    'Loja_1',
    'LojaX1',
    'Mercado 100%',
    'mercado centro',
    'Inativa',
  ];
  for (const [index, unitName] of storeNames.entries()) {
    const id = randomUUID();
    storeIds.push(id);
    await prisma.establishment.create({
      data: {
        id,
        brandName: 'Paridade',
        unitName,
        cnpj: `${tag}-${index}`,
        cityName: 'São Paulo',
        neighborhood: index % 2 ? 'Centro' : 'Pinheiros',
        regionId: index === 3 ? otherRegionId : regionId,
        isActive: unitName !== 'Inativa',
      },
    });
  }
  const categories = ['Mercearia', 'mercearia', 'Bebidas_frias', 'Limpeza'];
  for (let product = 0; product < 8; product += 1) {
    const productId = randomUUID();
    productIds.push(productId);
    await prisma.catalogProduct.create({
      data: {
        id: productId,
        slug: `${tag}-p${product}`,
        name:
          product % 3 === 0
            ? 'Café 50% off'
            : `Produto ${String.fromCharCode(90 - product)}`,
        category: categories[product % categories.length],
        defaultUnit: `${tag}-${product}`,
        isActive: product !== 7,
      },
    });
    for (let variant = 0; variant < 3; variant += 1) {
      const variantId = randomUUID();
      variantIds.push(variantId);
      await prisma.productVariant.create({
        data: {
          id: variantId,
          catalogProductId: productId,
          slug: `${tag}-p${product}-v${variant}`,
          displayName: `Variante ${variant} do ${product}`,
        },
      });
    }
  }
  const baseTime = Date.parse('2026-12-01T12:00:00Z');
  const offers = [];
  for (const [variantIndex, variantId] of variantIds.entries()) {
    const productId = productIds[Math.floor(variantIndex / 3)];
    for (const establishmentId of storeIds) {
      if (random() < 0.3) {
        continue;
      }
      const id = randomUUID();
      offerIds.push(id);
      offers.push({
        id,
        catalogProductId: productId,
        productVariantId: variantId,
        establishmentId,
        displayName: random() < 0.2 ? 'Oferta_especial' : 'Oferta',
        packageLabel: '1 un',
        // Poucos preços e horários distintos: força empates de preço e de observedAt.
        priceAmount: (5 + Math.floor(random() * 6) * 0.55).toFixed(2),
        availabilityStatus:
          random() < 0.1 ? ('unavailable' as const) : ('available' as const),
        confidenceLevel: (['high', 'medium', 'low'] as const)[
          Math.floor(random() * 3)
        ],
        sourceType: 'parity',
        observedAt: new Date(baseTime - Math.floor(random() * 3) * 3_600_000),
        isActive: random() > 0.05,
      });
    }
  }
  await prisma.productOffer.createMany({ data: offers });
});

afterAll(async () => {
  await prisma.productOffer.deleteMany({ where: { id: { in: offerIds } } });
  await prisma.productVariant.deleteMany({ where: { id: { in: variantIds } } });
  await prisma.catalogProduct.deleteMany({ where: { id: { in: productIds } } });
  await prisma.establishment.deleteMany({ where: { id: { in: storeIds } } });
  await prisma.region.deleteMany({
    where: { id: { in: [regionId, otherRegionId] } },
  });
  await prisma.$disconnect();
});

const normalize = (result: RegionalOfferRankingResult) => ({
  ...result,
  stores: [...result.stores].sort(),
  categories: [...result.categories].sort(),
});

describe('regional offer ranking parity (PostgreSQL)', () => {
  const filters: Array<[string, () => Omit<RegionalOfferFilter, 'regionId'>]> =
    [
      ['sem filtro', () => ({})],
      ['confiança', () => ({ confidence: 'medium' })],
      ['loja sem diferenciar caixa', () => ({ store: 'LOJA_1' })],
      ['loja com curinga', () => ({ store: 'mercado 100%' })],
      ['categoria sem diferenciar caixa', () => ({ category: 'MERCEARIA' })],
      ['categoria com _', () => ({ category: 'bebidas_frias' })],
      ['lojas próximas', () => ({ establishmentIds: storeIds.slice(0, 2) })],
      ['nenhuma loja próxima', () => ({ establishmentIds: [] })],
      [
        'busca por candidatos',
        () => ({
          text: {
            kind: 'candidates',
            offerIds: offerIds.slice(0, 5),
            productIds: productIds.slice(1, 2),
            variantIds: [],
            establishmentIds: storeIds.slice(2, 3),
          },
        }),
      ],
      [
        'busca sem candidatos',
        () => ({
          text: {
            kind: 'candidates',
            offerIds: [],
            productIds: [],
            variantIds: [],
            establishmentIds: [],
          },
        }),
      ],
      ['busca ampla', () => ({ text: { kind: 'broad', query: 'variante 1' } })],
      ['busca ampla com %', () => ({ text: { kind: 'broad', query: '50%' } })],
      ['busca ampla com _', () => ({ text: { kind: 'broad', query: 'a_e' } })],
      [
        'busca ampla por bairro',
        () => ({ text: { kind: 'broad', query: 'CENTRO' } }),
      ],
      [
        'filtros combinados',
        () => ({
          confidence: 'high',
          category: 'mercearia',
          text: { kind: 'broad', query: 'oferta' },
        }),
      ],
    ];

  it.each(filters)('%s', async (_label, build) => {
    const filter = { regionId, ...build() } as RegionalOfferFilter;
    const [fromSql, fromReference] = await Promise.all([
      sql.rank(filter),
      reference.rank(filter),
    ]);

    expect(normalize(fromSql)).toEqual(normalize(fromReference));
  });

  it('o cenário exercita empates e filtros não vazios', async () => {
    const all = await reference.rank({ regionId });
    expect(all.variants.length).toBeGreaterThan(10);
    expect(
      all.variants.some(
        (variant) => new Set(variant.prices).size < variant.prices.length,
      ),
    ).toBe(true);
    const store = await reference.rank({ regionId, store: 'LOJA_1' });
    expect(store.stores).toEqual(['Loja_1']);
  });

  it.each([
    ['name', '1'],
    ['lowest-price', '2'],
    ['highest-savings', '1'],
    ['highest-confidence', '3'],
    ['most-recent', '2'],
  ])('resposta da API idêntica: sort=%s page=%s', async (sort, page) => {
    const query = { sort, page, pageSize: '4' };
    const [fromSql, fromReference] = await Promise.all([
      new PublicPricingService(prisma, sql).listRegionOffers(`${tag}-a`, query),
      new PublicPricingService(prisma, reference).listRegionOffers(
        `${tag}-a`,
        query,
      ),
    ]);

    expect(fromSql.offers.length).toBeGreaterThan(0);
    expect(fromSql).toEqual(fromReference);
  });
});
