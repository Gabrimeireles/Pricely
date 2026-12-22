import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../persistence/prisma.service';

export const REGIONAL_OFFER_RANKING = Symbol('REGIONAL_OFFER_RANKING');

export type RegionalOfferTextFilter =
  | {
      kind: 'candidates';
      offerIds: string[];
      productIds: string[];
      variantIds: string[];
      establishmentIds: string[];
    }
  | { kind: 'broad'; query: string };

export type RegionalOfferFilter = {
  regionId: string;
  confidence?: 'high' | 'medium' | 'low';
  store?: string;
  category?: string;
  /** Lojas dentro do raio; lista vazia não casa nada. */
  establishmentIds?: string[];
  text?: RegionalOfferTextFilter;
};

export type RankedRegionalVariant = {
  productVariantId: string;
  productName: string;
  variantName: string;
  /** Ofertas da variante na ordem de exibição (observedAt desc, preço asc, id asc). */
  offerIds: string[];
  /** Preços na mesma ordem de offerIds. */
  prices: number[];
  /** Mais barata; empate: mais recente, depois id. */
  best: {
    priceAmount: number;
    observedAt: Date;
    confidenceLevel: 'high' | 'medium' | 'low';
  };
};

export type RegionalOfferRankingResult = {
  /** Na ordem da primeira oferta de cada variante. */
  variants: RankedRegionalVariant[];
  stores: string[];
  categories: string[];
  offerCount: number;
};

export interface RegionalOfferRanking {
  rank(filter: RegionalOfferFilter): Promise<RegionalOfferRankingResult>;
}

export const regionalOfferDisplayOrder: Prisma.ProductOfferOrderByWithRelationInput[] =
  [{ observedAt: 'desc' }, { priceAmount: 'asc' }, { id: 'asc' }];

/**
 * Implementação portátil, só com a API do Prisma: serve o Prisma falso dos testes e é a
 * referência do teste de paridade. Lenta em volume (carrega cada oferta).
 */
export class PrismaRegionalOfferRanking implements RegionalOfferRanking {
  constructor(private readonly prisma: PrismaService) {}

  async rank(filter: RegionalOfferFilter): Promise<RegionalOfferRankingResult> {
    const rows = await this.prisma.productOffer.findMany({
      where: buildRegionalOfferWhere(filter),
      select: {
        id: true,
        productVariantId: true,
        catalogProductId: true,
        establishmentId: true,
        priceAmount: true,
        observedAt: true,
        confidenceLevel: true,
      },
      orderBy: regionalOfferDisplayOrder,
    });
    const offers = await attachOfferRelations(this.prisma, rows);
    const byVariant = new Map<string, RankedRegionalVariant>();
    const stores = new Set<string>();
    const categories = new Set<string>();

    for (const offer of offers) {
      const priceAmount = Number(offer.priceAmount);
      stores.add(offer.establishment.unitName);
      categories.add(offer.catalogProduct.category);
      const current = byVariant.get(offer.productVariantId);
      if (!current) {
        byVariant.set(offer.productVariantId, {
          productVariantId: offer.productVariantId,
          productName: offer.catalogProduct.name,
          variantName: offer.productVariant.displayName,
          offerIds: [offer.id],
          prices: [priceAmount],
          best: {
            priceAmount,
            observedAt: offer.observedAt,
            confidenceLevel: offer.confidenceLevel,
          },
        });
        continue;
      }
      current.offerIds.push(offer.id);
      current.prices.push(priceAmount);
      // Linhas chegam por observedAt desc: no empate de preço a primeira já é a mais recente.
      if (priceAmount < current.best.priceAmount) {
        current.best = {
          priceAmount,
          observedAt: offer.observedAt,
          confidenceLevel: offer.confidenceLevel,
        };
        current.productName = offer.catalogProduct.name;
        current.variantName = offer.productVariant.displayName;
      }
    }

    return {
      variants: [...byVariant.values()],
      stores: [...stores],
      categories: [...categories],
      offerCount: offers.length,
    };
  }
}

/** Agrega por variante no Postgres: devolve uma linha por variante em vez de uma por oferta. */
@Injectable()
export class SqlRegionalOfferRanking implements RegionalOfferRanking {
  constructor(private readonly prisma: PrismaService) {}

  async rank(filter: RegionalOfferFilter): Promise<RegionalOfferRankingResult> {
    const filtered = buildFilteredOffersSql(filter);
    const [variants, [summary]] = await Promise.all([
      this.prisma.$queryRaw<
        Array<{
          productVariantId: string;
          productName: string;
          variantName: string;
          offerIds: string[];
          prices: number[];
          bestPrice: number;
          bestObservedAt: Date;
          bestConfidence: 'high' | 'medium' | 'low';
        }>
      >`
        WITH f AS (${filtered}),
        ranked AS (
          SELECT f.*,
            row_number() OVER (
              PARTITION BY "productVariantId"
              ORDER BY "priceAmount" ASC, "observedAt" DESC, id ASC
            ) AS best_rank
          FROM f
        )
        SELECT
          "productVariantId",
          (array_agg("productName" ORDER BY best_rank))[1] AS "productName",
          (array_agg("variantName" ORDER BY best_rank))[1] AS "variantName",
          array_agg(id ORDER BY display_pos) AS "offerIds",
          array_agg("priceAmount" ORDER BY display_pos) AS prices,
          (array_agg("priceAmount" ORDER BY best_rank))[1] AS "bestPrice",
          (array_agg("observedAt" ORDER BY best_rank))[1] AS "bestObservedAt",
          (array_agg("confidenceLevel" ORDER BY best_rank))[1] AS "bestConfidence"
        FROM ranked
        GROUP BY "productVariantId"
        ORDER BY min(display_pos)
      `,
      this.prisma.$queryRaw<
        Array<{
          stores: string[] | null;
          categories: string[] | null;
          offerCount: number;
        }>
      >`
        WITH f AS (${filtered})
        SELECT
          array_agg(DISTINCT "unitName") AS stores,
          array_agg(DISTINCT category) AS categories,
          count(*)::int AS "offerCount"
        FROM f
      `,
    ]);

    return {
      variants: variants.map((row) => ({
        productVariantId: row.productVariantId,
        productName: row.productName,
        variantName: row.variantName,
        offerIds: row.offerIds,
        prices: row.prices,
        best: {
          priceAmount: row.bestPrice,
          observedAt: row.bestObservedAt,
          confidenceLevel: row.bestConfidence,
        },
      })),
      stores: summary?.stores ?? [],
      categories: summary?.categories ?? [],
      offerCount: summary?.offerCount ?? 0,
    };
  }
}

function buildFilteredOffersSql(filter: RegionalOfferFilter): Prisma.Sql {
  const conditions: Prisma.Sql[] = [
    Prisma.sql`o."isActive" = true`,
    Prisma.sql`o."availabilityStatus" = 'available'`,
    Prisma.sql`e."isActive" = true`,
    Prisma.sql`e."regionId" = ${filter.regionId}::uuid`,
    Prisma.sql`c."isActive" = true`,
  ];
  if (filter.confidence) {
    conditions.push(
      Prisma.sql`o."confidenceLevel" = ${filter.confidence}::"OfferConfidenceLevel"`,
    );
  }
  if (filter.establishmentIds) {
    conditions.push(Prisma.sql`e.id = ANY(${filter.establishmentIds}::uuid[])`);
  }
  if (filter.store) {
    conditions.push(Prisma.sql`lower(e."unitName") = lower(${filter.store})`);
  }
  if (filter.category) {
    conditions.push(Prisma.sql`lower(c.category) = lower(${filter.category})`);
  }
  if (filter.text?.kind === 'candidates') {
    const { offerIds, productIds, variantIds, establishmentIds } = filter.text;
    const candidates = [
      offerIds.length && Prisma.sql`o.id = ANY(${offerIds}::uuid[])`,
      productIds.length &&
        Prisma.sql`o."catalogProductId" = ANY(${productIds}::uuid[])`,
      variantIds.length &&
        Prisma.sql`o."productVariantId" = ANY(${variantIds}::uuid[])`,
      establishmentIds.length &&
        Prisma.sql`o."establishmentId" = ANY(${establishmentIds}::uuid[])`,
    ].filter((entry): entry is Prisma.Sql => Boolean(entry));
    conditions.push(
      candidates.length
        ? Prisma.sql`(${Prisma.join(candidates, ' OR ')})`
        : Prisma.sql`false`,
    );
  }
  if (filter.text?.kind === 'broad') {
    const pattern = `%${escapeLikePattern(filter.text.query)}%`;
    conditions.push(Prisma.sql`(
      o."displayName" ILIKE ${pattern} OR o."packageLabel" ILIKE ${pattern}
      OR c.name ILIKE ${pattern} OR v."displayName" ILIKE ${pattern}
      OR e."unitName" ILIKE ${pattern} OR e.neighborhood ILIKE ${pattern}
    )`);
  }

  return Prisma.sql`
    SELECT
      o.id,
      o."productVariantId",
      o."priceAmount"::float8 AS "priceAmount",
      o."observedAt",
      o."confidenceLevel"::text AS "confidenceLevel",
      e."unitName",
      c.name AS "productName",
      c.category,
      v."displayName" AS "variantName",
      row_number() OVER (
        ORDER BY o."observedAt" DESC, o."priceAmount" ASC, o.id ASC
      ) AS display_pos
    FROM "ProductOffer" o
    JOIN "Establishment" e ON e.id = o."establishmentId"
    JOIN "CatalogProduct" c ON c.id = o."catalogProductId"
    JOIN "ProductVariant" v ON v.id = o."productVariantId"
    WHERE ${Prisma.join(conditions, ' AND ')}
  `;
}

/** O mesmo filtro em Prisma: usado pela implementação portátil. */
export function buildRegionalOfferWhere(
  filter: RegionalOfferFilter,
): Prisma.ProductOfferWhereInput {
  // equals + insensitive vira ILIKE sem escape no Prisma: "Loja_1" casaria "LojaX1".
  const insensitive = (value: string) => ({
    equals: escapeLikePattern(value),
    mode: 'insensitive' as const,
  });

  return {
    isActive: true,
    availabilityStatus: 'available',
    ...(filter.confidence ? { confidenceLevel: filter.confidence } : {}),
    establishment: {
      isActive: true,
      regionId: filter.regionId,
      ...(filter.establishmentIds
        ? { id: { in: filter.establishmentIds } }
        : {}),
      ...(filter.store ? { unitName: insensitive(filter.store) } : {}),
    },
    catalogProduct: {
      isActive: true,
      ...(filter.category ? { category: insensitive(filter.category) } : {}),
    },
    ...(filter.text ? buildTextWhere(filter.text) : {}),
  };
}

function buildTextWhere(
  text: RegionalOfferTextFilter,
): Prisma.ProductOfferWhereInput {
  if (text.kind === 'broad') {
    const contains = { contains: text.query, mode: 'insensitive' as const };
    return {
      OR: [
        { displayName: contains },
        { packageLabel: contains },
        { catalogProduct: { name: contains } },
        { productVariant: { displayName: contains } },
        { establishment: { unitName: contains } },
        { establishment: { neighborhood: contains } },
      ],
    };
  }

  const candidates: Prisma.ProductOfferWhereInput[] = [];
  if (text.offerIds.length) {
    candidates.push({ id: { in: text.offerIds } });
  }
  if (text.productIds.length) {
    candidates.push({ catalogProductId: { in: text.productIds } });
  }
  if (text.variantIds.length) {
    candidates.push({ productVariantId: { in: text.variantIds } });
  }
  if (text.establishmentIds.length) {
    candidates.push({ establishmentId: { in: text.establishmentIds } });
  }

  return candidates.length ? { OR: candidates } : { id: { in: [] } };
}

function escapeLikePattern(value: string) {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export async function attachOfferRelations<
  T extends {
    catalogProductId: string;
    productVariantId: string;
    establishmentId: string;
  },
>(prisma: PrismaService, rows: T[]) {
  const unique = (key: keyof T) => [
    ...new Set(rows.map((row) => row[key] as string)),
  ];
  const [products, variants, establishments] = await Promise.all([
    prisma.catalogProduct.findMany({
      where: { id: { in: unique('catalogProductId') } },
      select: { id: true, name: true, category: true, imageUrl: true },
    }),
    prisma.productVariant.findMany({
      where: { id: { in: unique('productVariantId') } },
      select: { id: true, displayName: true, imageUrl: true },
    }),
    prisma.establishment.findMany({
      where: { id: { in: unique('establishmentId') } },
      select: { id: true, unitName: true, neighborhood: true },
    }),
  ]);
  const byId = <E extends { id: string }>(entries: E[]) =>
    new Map(entries.map((entry) => [entry.id, entry]));
  const productById = byId(products);
  const variantById = byId(variants);
  const establishmentById = byId(establishments);

  return rows.flatMap((row) => {
    const catalogProduct = productById.get(row.catalogProductId);
    const productVariant = variantById.get(row.productVariantId);
    const establishment = establishmentById.get(row.establishmentId);
    return catalogProduct && productVariant && establishment
      ? [{ ...row, catalogProduct, productVariant, establishment }]
      : [];
  });
}
