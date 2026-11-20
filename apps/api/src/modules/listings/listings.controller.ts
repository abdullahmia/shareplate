import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  type AuthenticatedUser,
  ERROR_CODES,
  MAX_IMAGE_SIZE_BYTES,
  MAX_LISTING_PHOTOS,
} from '@shareplate/common';
import {
  type CancelListingInput,
  cancelListingSchema,
  type CreateListingInput,
  createListingSchema,
  type CreateRecurringScheduleInput,
  createRecurringScheduleSchema,
  type DiscoverListingsQuery,
  discoverListingsQuerySchema,
  type MyListingsQuery,
  myListingsQuerySchema,
  type UpdateListingInput,
  updateListingSchema,
  type UpdateRecurringScheduleInput,
  updateRecurringScheduleSchema,
} from '@shareplate/validations';
import type { FastifyRequest } from 'fastify';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ListingPhotosService, type PhotoUpload } from './listing-photos.service';
import { ListingsService } from './listings.service';
import { RecurringListingsService } from './recurring-listings.service';

@ApiTags('Listings')
@Controller('listings')
export class ListingsController {
  constructor(
    private readonly listingsService: ListingsService,
    private readonly listingPhotosService: ListingPhotosService,
    private readonly recurringListingsService: RecurringListingsService,
  ) {}

  @Public()
  @Get('discover')
  @ApiOperation({ summary: 'Discover and filter available surplus food listings (FR-22, FR-23)' })
  async discover(
    @Query(new ZodValidationPipe(discoverListingsQuerySchema)) query: DiscoverListingsQuery,
  ) {
    return this.listingsService.discoverListings(query);
  }

  @Post('photos')
  @ApiBearerAuth()
  @Roles('donor')
  @Throttle({ default: { limit: 30, ttl: 600000 } })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['files'],
      properties: { files: { type: 'array', items: { type: 'string', format: 'binary' } } },
    },
  })
  @ApiOperation({
    summary: 'Upload 1-5 JPG/PNG/WEBP listing photos up to 5 MB each (FR-14, NFR-10)',
  })
  async uploadPhotos(@CurrentUser() user: AuthenticatedUser, @Req() request: FastifyRequest) {
    const uploads = await this.readPhotoUploads(request);
    return this.listingPhotosService.uploadPhotos(user.id, uploads);
  }

  @Post()
  @ApiBearerAuth()
  @Roles('donor')
  @ApiOperation({ summary: 'Create a new surplus food listing (FR-14..FR-17, NFR-22)' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createListingSchema)) body: CreateListingInput,
  ) {
    return this.listingsService.createListing(user, body);
  }

  @Get('my')
  @ApiBearerAuth()
  @Roles('donor')
  @ApiOperation({ summary: "List the donor's listings by tab with per-tab counts (UI-2, FR-18)" })
  async listMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(myListingsQuerySchema)) query: MyListingsQuery,
  ) {
    return this.listingsService.listMyListings(user, query);
  }

  @Get('recurring')
  @ApiBearerAuth()
  @Roles('donor')
  @ApiOperation({ summary: 'List my recurring listing schedules (FR-21)' })
  async listRecurring(@CurrentUser() user: AuthenticatedUser) {
    return this.recurringListingsService.listSchedules(user);
  }

  @Post('recurring')
  @ApiBearerAuth()
  @Roles('donor')
  @ApiOperation({ summary: 'Repeat a listing on chosen weekdays at a local time (FR-21)' })
  async createRecurring(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createRecurringScheduleSchema)) body: CreateRecurringScheduleInput,
  ) {
    return this.recurringListingsService.createSchedule(user, body);
  }

  @Patch('recurring/:id')
  @ApiBearerAuth()
  @Roles('donor')
  @ApiOperation({ summary: 'Change days/time of, pause or resume a recurring schedule (FR-21)' })
  async updateRecurring(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) scheduleId: string,
    @Body(new ZodValidationPipe(updateRecurringScheduleSchema)) body: UpdateRecurringScheduleInput,
  ) {
    return this.recurringListingsService.updateSchedule(user, scheduleId, body);
  }

  @Get(':id')
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Listing details; the exact address only for the donor, admins and accepted claimants (FR-17, FR-35)',
  })
  async getOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) listingId: string,
  ) {
    return this.listingsService.getListing(user, listingId);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @Roles('donor', 'admin')
  @ApiOperation({ summary: 'Edit a listing that has not been picked up (FR-18)' })
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) listingId: string,
    @Body(new ZodValidationPipe(updateListingSchema)) body: UpdateListingInput,
    @Ip() ipAddress: string,
  ) {
    return this.listingsService.updateListing(user, listingId, body, ipAddress ?? null);
  }

  @Post(':id/pause')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @Roles('donor')
  @ApiOperation({ summary: 'Toggle a listing between listed and paused (FR-18)' })
  async togglePause(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) listingId: string,
  ) {
    return this.listingsService.togglePause(user, listingId);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @Roles('donor', 'admin')
  @ApiOperation({
    summary: 'Cancel an uncollected listing and notify Recipients with open claims (FR-18)',
  })
  async cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) listingId: string,
    @Body(new ZodValidationPipe(cancelListingSchema.default({}))) body: CancelListingInput,
    @Ip() ipAddress: string,
  ) {
    return this.listingsService.cancelListing(user, listingId, body, ipAddress ?? null);
  }

  @Get(':id/template')
  @ApiBearerAuth()
  @Roles('donor')
  @ApiOperation({ summary: 'Pre-filled payload to repeat a past listing (FR-20)' })
  async getTemplate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) listingId: string,
  ) {
    return this.listingsService.getTemplate(user, listingId);
  }

  private async readPhotoUploads(request: FastifyRequest): Promise<PhotoUpload[]> {
    if (!request.isMultipart()) {
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: 'Expected a multipart/form-data upload',
      });
    }

    const uploads: PhotoUpload[] = [];
    try {
      const parts = request.parts({
        limits: { fileSize: MAX_IMAGE_SIZE_BYTES, files: MAX_LISTING_PHOTOS, fields: 5 },
      });
      for await (const part of parts) {
        if (part.type === 'file') {
          uploads.push({ fileName: part.filename, buffer: await part.toBuffer() });
        }
      }
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'FST_REQ_FILE_TOO_LARGE') {
        throw new BadRequestException({
          errorCode: ERROR_CODES.FILE_TOO_LARGE,
          message: 'Each photo must be 5 MB or smaller',
        });
      }
      if (code === 'FST_FILES_LIMIT') {
        throw new BadRequestException({
          errorCode: ERROR_CODES.VALIDATION_ERROR,
          message: `Upload at most ${MAX_LISTING_PHOTOS} photos at a time`,
        });
      }
      if (code?.startsWith('FST_')) {
        throw new BadRequestException({
          errorCode: ERROR_CODES.VALIDATION_ERROR,
          message: (error as Error).message,
        });
      }
      throw error;
    }

    if (uploads.length === 0) {
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: 'At least one photo is required',
        details: { files: ['At least one photo is required'] },
      });
    }
    return uploads;
  }
}
