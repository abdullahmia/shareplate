import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { RolesGuard } from './common/guards/roles.guard';
import { SupabaseAuthGuard } from './common/guards/supabase-auth.guard';
import { DatabaseModule } from './database/database.module';
import { ClaimLifecycleJob } from './jobs/claim-lifecycle.job';
import { ListingLifecycleJob } from './jobs/listing-lifecycle.job';
import { NotificationJob } from './jobs/notification.job';
import { RetentionJob } from './jobs/retention.job';
import { AdminModule } from './modules/admin/admin.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { ClaimsModule } from './modules/claims/claims.module';
import { HealthModule } from './modules/health/health.module';
import { ImpactModule } from './modules/impact/impact.module';
import { ListingsModule } from './modules/listings/listings.module';
import { MessagesModule } from './modules/messages/messages.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { PublicModule } from './modules/public/public.module';
import { RatingsModule } from './modules/ratings/ratings.module';
import { ReferenceDataModule } from './modules/reference-data/reference-data.module';
import { SearchAlertsModule } from './modules/search-alerts/search-alerts.module';
import { ReportsModule } from './modules/reports/reports.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    DatabaseModule,
    AuditModule,
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),
    HealthModule,
    AuthModule,
    UsersModule,
    ReferenceDataModule,
    OrganizationsModule,
    ListingsModule,
    ClaimsModule,
    SearchAlertsModule,
    NotificationsModule,
    MessagesModule,
    RatingsModule,
    ReportsModule,
    ImpactModule,
    AdminModule,
    PublicModule,
  ],
  providers: [
    RetentionJob,
    ListingLifecycleJob,
    ClaimLifecycleJob,
    NotificationJob,
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: SupabaseAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
