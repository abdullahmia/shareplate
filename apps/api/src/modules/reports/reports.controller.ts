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
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { type AuthenticatedUser, MAX_REPORT_EVIDENCE_PHOTOS } from '@shareplate/common';
import {
  type CreateReportInput,
  createReportSchema,
  type ListReportsQuery,
  listReportsQuerySchema,
  type ResolveReportInput,
  resolveReportSchema,
} from '@shareplate/validations';
import type { FastifyRequest } from 'fastify';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { readMultipartImages } from '../../common/utils/image-upload.util';
import { ReportsService } from './reports.service';

@ApiTags('Reports')
@ApiBearerAuth()
@Roles('donor', 'recipient')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post('evidence')
  @Throttle({ default: { limit: 60, ttl: 3600000 } })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['files'],
      properties: { files: { type: 'array', items: { type: 'string', format: 'binary' } } },
    },
  })
  @ApiOperation({ summary: 'Upload 1–5 evidence photos to the private bucket (FR-44, NFR-10)' })
  async uploadEvidence(@CurrentUser() user: AuthenticatedUser, @Req() request: FastifyRequest) {
    const uploads = await readMultipartImages(request, MAX_REPORT_EVIDENCE_PHOTOS);
    return this.reportsService.uploadEvidence(user, uploads);
  }

  @Post()
  // Coarse per-IP guard; the per-reporter limit is enforced by the service
  @Throttle({ default: { limit: 60, ttl: 3600000 } })
  @ApiOperation({
    summary: 'Report a food safety issue, no-show, misconduct or listing (FR-44, FR-45)',
  })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createReportSchema)) body: CreateReportInput,
  ) {
    return this.reportsService.createReport(user, body);
  }

  @Get('my')
  @ApiOperation({ summary: 'Reports filed by the current user and their status' })
  async listMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listReportsQuerySchema)) query: ListReportsQuery,
  ) {
    return this.reportsService.listMyReports(user, query);
  }
}

@ApiTags('Admin')
@ApiBearerAuth()
@Roles('admin')
@Controller('admin/reports')
export class AdminReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get()
  @ApiOperation({ summary: 'Moderation queue filterable by status and category (FR-46)' })
  async list(@Query(new ZodValidationPipe(listReportsQuerySchema)) query: ListReportsQuery) {
    return this.reportsService.listReports(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One report with signed evidence links and target context (FR-46)' })
  async findOne(@Param('id', new ParseUUIDPipe()) reportId: string) {
    return this.reportsService.getReport(reportId);
  }

  @Post(':id/review')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark an open report as under review (FR-46)' })
  async startReview(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) reportId: string,
  ) {
    return this.reportsService.startReview(admin, reportId);
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Resolve or dismiss with an optional moderation action, audited (FR-46, FR-56)',
  })
  async resolve(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) reportId: string,
    @Body(new ZodValidationPipe(resolveReportSchema)) body: ResolveReportInput,
    @Ip() ipAddress: string,
  ) {
    return this.reportsService.resolveReport(admin, reportId, body, ipAddress ?? null);
  }
}
