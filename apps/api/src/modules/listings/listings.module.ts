import { Module } from '@nestjs/common';
import { ListingPhotosService } from './listing-photos.service';
import { ListingsController } from './listings.controller';
import { ListingsService } from './listings.service';
import { RecurringListingsService } from './recurring-listings.service';

@Module({
  controllers: [ListingsController],
  providers: [ListingsService, ListingPhotosService, RecurringListingsService],
  exports: [ListingsService, RecurringListingsService],
})
export class ListingsModule {}
