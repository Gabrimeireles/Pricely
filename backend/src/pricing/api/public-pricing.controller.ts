import { Controller, Get, Param, Query } from '@nestjs/common';

import { PublicPricingService } from '../application/public-pricing.service';

function parseOptionalFloat(raw: string | undefined): number | undefined {
  const value = raw === undefined ? Number.NaN : Number.parseFloat(raw);
  return Number.isNaN(value) ? undefined : value;
}

@Controller()
export class PublicPricingController {
  constructor(private readonly publicPricingService: PublicPricingService) {}

  @Get('regions/:regionSlug/offers')
  async listRegionOffers(
    @Param('regionSlug') regionSlug: string,
    @Query('q') query?: string,
    @Query('store') store?: string,
    @Query('category') category?: string,
    @Query('confidence') confidence?: string,
    @Query('sort') sort?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('latitude') latitudeRaw?: string,
    @Query('longitude') longitudeRaw?: string,
    @Query('coverageRadiusKm') coverageRadiusKmRaw?: string,
  ) {

    return this.publicPricingService.listRegionOffers(regionSlug, {
      query,
      store,
      category,
      confidence,
      sort,
      page,
      pageSize,
      latitude: parseOptionalFloat(latitudeRaw),
      longitude: parseOptionalFloat(longitudeRaw),
      coverageRadiusKm: parseOptionalFloat(coverageRadiusKmRaw),
    });
  }

  @Get('offers/:offerId')
  async getOfferDetail(@Param('offerId') offerId: string) {
    return this.publicPricingService.getOfferDetail(offerId);
  }
}
