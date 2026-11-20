import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedUser } from '@shareplate/common';
import {
  type CancelOrDeclineClaimInput,
  cancelOrDeclineClaimSchema,
  type ConfirmHandoverInput,
  confirmHandoverSchema,
  type CreateClaimInput,
  createClaimSchema,
  type MyClaimsQuery,
  myClaimsQuerySchema,
  type UpdatePickupArrangementInput,
  updatePickupArrangementSchema,
} from '@shareplate/validations';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { VerifiedRecipientGuard } from '../../common/guards/verified-recipient.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ClaimsService } from './claims.service';

const optionalReason = new ZodValidationPipe(cancelOrDeclineClaimSchema.default({}));

@ApiTags('Claims')
@ApiBearerAuth()
@Controller('claims')
export class ClaimsController {
  constructor(private readonly claimsService: ClaimsService) {}

  @Post()
  @Roles('recipient')
  @UseGuards(VerifiedRecipientGuard)
  @ApiOperation({
    summary: 'Claim part or all of a listing; auto-accepted when the listing allows it (FR-11, FR-24, FR-25)',
  })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createClaimSchema)) body: CreateClaimInput,
  ) {
    return this.claimsService.createClaim(user, body);
  }

  @Get('my')
  @Roles('recipient', 'donor')
  @ApiOperation({
    summary: "A Recipient's claims, or the claims on a Donor's listings, by status (FR-33)",
  })
  async listMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(myClaimsQuerySchema)) query: MyClaimsQuery,
  ) {
    return this.claimsService.listMyClaims(user, query);
  }

  @Get(':id')
  @Roles('recipient', 'donor', 'admin')
  @ApiOperation({ summary: 'One claim, for its Recipient, the listing Donor or an admin (FR-33)' })
  async findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) claimId: string,
  ) {
    return this.claimsService.getClaimForUser(user, claimId);
  }

  @Patch(':id/pickup-arrangement')
  @Roles('recipient')
  @ApiOperation({
    summary: 'Set the collector and pickup time within the pickup window (FR-29)',
  })
  async updatePickupArrangement(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) claimId: string,
    @Body(new ZodValidationPipe(updatePickupArrangementSchema)) body: UpdatePickupArrangementInput,
  ) {
    return this.claimsService.updatePickupArrangement(user, claimId, body);
  }

  @Get(':id/handover-details')
  @Roles('recipient', 'donor')
  @ApiOperation({
    summary:
      'Exact pickup address once accepted (FR-35); the handover code only for the Recipient (FR-34)',
  })
  async handoverDetails(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) claimId: string,
  ) {
    return this.claimsService.getHandoverDetails(user, claimId);
  }

  @Post(':id/confirm-handover')
  @HttpCode(HttpStatus.OK)
  @Roles('donor')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({
    summary: 'Donor enters the handover code to close the claim (FR-33, FR-34, FR-48)',
  })
  async confirmHandover(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) claimId: string,
    @Body(new ZodValidationPipe(confirmHandoverSchema)) body: ConfirmHandoverInput,
  ) {
    return this.claimsService.confirmHandover(user, claimId, body);
  }

  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  @Roles('donor')
  @ApiOperation({ summary: 'Accept a pending claim atomically (FR-25, FR-26, Sec 8.3)' })
  async accept(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) claimId: string,
  ) {
    return this.claimsService.acceptClaim(user, claimId);
  }

  @Post(':id/decline')
  @HttpCode(HttpStatus.OK)
  @Roles('donor')
  @ApiOperation({ summary: 'Decline a pending claim with an optional reason (FR-25)' })
  async decline(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) claimId: string,
    @Body(optionalReason) body: CancelOrDeclineClaimInput,
  ) {
    return this.claimsService.declineClaim(user, claimId, body);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @Roles('recipient', 'donor')
  @ApiOperation({
    summary: 'Cancel a claim before pickup; an accepted claim releases its quantity (FR-27)',
  })
  async cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) claimId: string,
    @Body(optionalReason) body: CancelOrDeclineClaimInput,
  ) {
    return this.claimsService.cancelClaim(user, claimId, body);
  }
}

@ApiTags('Claims')
@ApiBearerAuth()
@Controller('listings/:listingId/claims')
export class ListingClaimsController {
  constructor(private readonly claimsService: ClaimsService) {}

  @Get()
  @Roles('donor', 'admin')
  @ApiOperation({ summary: 'All claims submitted on a listing, for its donor (FR-25)' })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Param('listingId', new ParseUUIDPipe()) listingId: string,
  ) {
    return this.claimsService.listListingClaims(user, listingId);
  }
}
