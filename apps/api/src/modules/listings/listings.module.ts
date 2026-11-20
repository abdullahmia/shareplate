import { Module } from '@nestjs/common';
import { SearchAlertsModule } from '../search-alerts/search-alerts.module';
import { ListingPhotosService } from './listing-photos.service';
import { ListingsController } from './listings.controller';
import { ListingsService } from './listings.service';
import { RecurringListingsService } from './recurring-listings.service';

@Module({
  imports: [SearchAlertsModule],
  controllers: [ListingsController],
  providers: [ListingsService, ListingPhotosService, RecurringListingsService],
  exports: [ListingsService, RecurringListingsService],
})
export class ListingsModule {}
