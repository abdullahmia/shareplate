import {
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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { type AuthenticatedUser, MAX_LISTING_PHOTOS } from '@shareplate/common';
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
import { VerifiedDonorGuard } from '../../common/guards/verified-donor.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { readMultipartImages } from '../../common/utils/image-upload.util';
import { ListingPhotosService } from './listing-photos.service';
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
  @UseGuards(VerifiedDonorGuard)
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
    const uploads = await readMultipartImages(request, MAX_LISTING_PHOTOS);
    return this.listingPhotosService.uploadPhotos(user.id, uploads);
  }

  @Post()
  @ApiBearerAuth()
  @Roles('donor')
  @UseGuards(VerifiedDonorGuard)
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
  @UseGuards(VerifiedDonorGuard)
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
}
