import { Module } from '@nestjs/common';
import { ListingsModule } from '../listings/listings.module';
import { OrganizationsModule } from '../organizations/organizations.module';
import { AdminAnalyticsService } from './admin-analytics.service';
import { AdminListingsService } from './admin-listings.service';
import { AdminUsersService } from './admin-users.service';
import { AdminController, AdminListingsController, AdminUsersController } from './admin.controller';

/** The administration console (Spec 10, FR-53 to FR-56). */
@Module({
  imports: [OrganizationsModule, ListingsModule],
  controllers: [AdminController, AdminUsersController, AdminListingsController],
  providers: [AdminAnalyticsService, AdminUsersService, AdminListingsService],
})
export class AdminModule {}
