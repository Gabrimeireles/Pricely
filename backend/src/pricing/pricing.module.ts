import { Module } from '@nestjs/common';

import { PrismaModule } from '../persistence/prisma.module';
import { PublicPricingService } from './application/public-pricing.service';
import { PublicSearchMetricsService } from './application/public-search-metrics.service';
import { PublicPricingController } from './api/public-pricing.controller';
import { OfferManagementService } from './application/offer-management.service';
import {
  REGIONAL_OFFER_RANKING,
  SqlRegionalOfferRanking,
} from './application/regional-offer-ranking';

@Module({
  imports: [PrismaModule],
  providers: [
    PublicPricingService,
    PublicSearchMetricsService,
    OfferManagementService,
    { provide: REGIONAL_OFFER_RANKING, useClass: SqlRegionalOfferRanking },
  ],
  controllers: [PublicPricingController],
  exports: [
    PublicPricingService,
    PublicSearchMetricsService,
    OfferManagementService,
  ],
})
export class PricingModule {}
