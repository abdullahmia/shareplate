import { Module } from '@nestjs/common';
import { ImpactModule } from '../impact/impact.module';
import { ClaimsController, ListingClaimsController } from './claims.controller';
import { ClaimsService } from './claims.service';

@Module({
  imports: [ImpactModule],
  controllers: [ClaimsController, ListingClaimsController],
  providers: [ClaimsService],
  exports: [ClaimsService],
})
export class ClaimsModule {}
