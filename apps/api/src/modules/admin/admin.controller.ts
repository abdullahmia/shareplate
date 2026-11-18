import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '@shareplate/common';
import {
  type AdminVerificationDecisionInput,
  adminVerificationDecisionSchema,
  type AdminVerificationQueueQuery,
  adminVerificationQueueQuerySchema,
} from '@shareplate/validations';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { OrganizationsService } from '../organizations/organizations.service';
import { AdminService } from './admin.service';

@ApiTags('Admin')
@ApiBearerAuth()
@Roles('admin')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly organizationsService: OrganizationsService,
  ) {}

  @Get('analytics')
  @ApiOperation({ summary: 'Get administrator analytics overview (FR-55)' })
  async getAnalytics(@CurrentUser() admin: AuthenticatedUser) {
    return this.adminService.getAnalytics(admin);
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
