import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '@shareplate/common';
import {
  type CreateListingInput,
  createListingSchema,
  type DiscoverListingsQuery,
  discoverListingsQuerySchema,
} from '@shareplate/validations';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ListingsService } from './listings.service';

@ApiTags('Listings')
@Controller('listings')
export class ListingsController {
  constructor(private readonly listingsService: ListingsService) {}

  @Public()
  @Get('discover')
  @ApiOperation({ summary: 'Discover and filter available surplus food listings (FR-22, FR-23)' })
  async discover(
    @Query(new ZodValidationPipe(discoverListingsQuerySchema)) query: DiscoverListingsQuery,
  ) {
    return this.listingsService.discoverListings(query);
  }

  @Post()
  @ApiBearerAuth()
  @Roles('donor')
  @ApiOperation({ summary: 'Create a new surplus food listing (FR-14..FR-17)' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createListingSchema)) body: CreateListingInput,
  ) {
    return this.listingsService.createListing(user, body);
  }
}
