import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '@shareplate/common';
import {
  type AdminAnalyticsQuery,
  adminAnalyticsQuerySchema,
  type AdminListingsQuery,
  adminListingsQuerySchema,
  type AdminModerateUserInput,
  adminModerateUserSchema,
  type AdminRemoveListingInput,
  adminRemoveListingSchema,
  type AdminSuspendUserInput,
  adminSuspendUserSchema,
  type AdminUsersQuery,
  adminUsersQuerySchema,
  type AdminVerificationDecisionInput,
  adminVerificationDecisionSchema,
  type AdminVerificationQueueQuery,
  adminVerificationQueueQuerySchema,
  type AuditLogQuery,
  auditLogQuerySchema,
  type UpdateListingInput,
  updateListingSchema,
} from '@shareplate/validations';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuditLogService } from '../audit/audit-log.service';
import { ListingsService } from '../listings/listings.service';
import { OrganizationsService } from '../organizations/organizations.service';
import { AdminAnalyticsService } from './admin-analytics.service';
import { AdminListingsService } from './admin-listings.service';
import { AdminUsersService } from './admin-users.service';

/** Analytics, organization verification and the audit log (FR-10, FR-55, FR-56). */
@ApiTags('Admin')
@ApiBearerAuth()
@Roles('admin')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly analyticsService: AdminAnalyticsService,
    private readonly organizationsService: OrganizationsService,
    private readonly auditLogService: AuditLogService,
  ) {}

  @Get('analytics')
  @ApiOperation({
    summary: 'Listings, claims, completion rate, time-to-claim and active users by date and area (FR-55)',
  })
  async getAnalytics(
    @Query(new ZodValidationPipe(adminAnalyticsQuerySchema)) query: AdminAnalyticsQuery,
  ) {
    return this.analyticsService.getAnalytics(query);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Search the immutable administrator audit log (FR-56, NFR-20)' })
  async listAuditLogs(@Query(new ZodValidationPipe(auditLogQuerySchema)) query: AuditLogQuery) {
    return this.auditLogService.list(query);
  }

  @Get('verifications')
  @ApiOperation({ summary: 'List the organization verification queue by status and role (FR-10)' })
  async listVerifications(
    @Query(new ZodValidationPipe(adminVerificationQueueQuerySchema))
    query: AdminVerificationQueueQuery,
  ) {
    return this.organizationsService.listVerificationQueue(query);
  }

  @Get('verifications/:id')
  @ApiOperation({
    summary: 'View organization details with 15-minute signed document URLs (FR-10, NFR-12)',
  })
  async getVerification(@Param('id', new ParseUUIDPipe()) organizationId: string) {
    return this.organizationsService.getVerificationDetail(organizationId);
  }

  @Post('verifications/:id/decision')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Approve, reject or request more info with a recorded reason (FR-10, FR-12, FR-56)',
  })
  async decideVerification(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) organizationId: string,
    @Body(new ZodValidationPipe(adminVerificationDecisionSchema))
    body: AdminVerificationDecisionInput,
    @Ip() ipAddress: string,
  ) {
    return this.organizationsService.decideVerification(
      admin,
      organizationId,
      body,
      ipAddress ?? null,
    );
  }
}

/** The user console (FR-53). */
@ApiTags('Admin')
@ApiBearerAuth()
@Roles('admin')
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly adminUsersService: AdminUsersService) {}

  @Get()
  @ApiOperation({ summary: 'Search users by name, email or phone; filter by role and status (FR-53)' })
  async listUsers(@Query(new ZodValidationPipe(adminUsersQuerySchema)) query: AdminUsersQuery) {
    return this.adminUsersService.listUsers(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Inspect a user: profile, organization, activity and reports (FR-53)' })
  async getUser(@Param('id', new ParseUUIDPipe()) userId: string) {
    return this.adminUsersService.getUser(userId);
  }

  @Post(':id/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Suspend or ban with a reason; revokes sessions and cancels open activity (FR-53, FR-56)',
  })
  async suspendUser(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) userId: string,
    @Body(new ZodValidationPipe(adminSuspendUserSchema)) body: AdminSuspendUserInput,
    @Ip() ipAddress: string,
  ) {
    return this.adminUsersService.suspendUser(admin, userId, body, ipAddress ?? null);
  }

  @Post(':id/reactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reactivate a suspended or banned user with a reason (FR-53, FR-56)' })
  async reactivateUser(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) userId: string,
    @Body(new ZodValidationPipe(adminModerateUserSchema)) body: AdminModerateUserInput,
    @Ip() ipAddress: string,
  ) {
    return this.adminUsersService.reactivateUser(admin, userId, body, ipAddress ?? null);
  }
}

/** Listing moderation (FR-54). */
@ApiTags('Admin')
@ApiBearerAuth()
@Roles('admin')
@Controller('admin/listings')
export class AdminListingsController {
  constructor(
    private readonly adminListingsService: AdminListingsService,
    private readonly listingsService: ListingsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Search all listings across statuses and areas (FR-54)' })
  async listListings(
    @Query(new ZodValidationPipe(adminListingsQuerySchema)) query: AdminListingsQuery,
  ) {
    return this.adminListingsService.listListings(query);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit any listing; the change is audited with before/after (FR-54, FR-56)' })
  async updateListing(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) listingId: string,
    @Body(new ZodValidationPipe(updateListingSchema)) body: UpdateListingInput,
    @Ip() ipAddress: string,
  ) {
    return this.listingsService.updateListing(admin, listingId, body, ipAddress ?? null);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Remove a listing with a reason; notifies the Donor and claimants (FR-54, FR-56)',
  })
  async removeListing(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) listingId: string,
    @Body(new ZodValidationPipe(adminRemoveListingSchema)) body: AdminRemoveListingInput,
    @Ip() ipAddress: string,
  ) {
    return this.listingsService.cancelListing(admin, listingId, body, ipAddress ?? null);
  }
}
