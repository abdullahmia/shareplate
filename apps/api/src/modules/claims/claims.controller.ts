import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '@shareplate/common';
import {
  type CancelOrDeclineClaimInput,
  cancelOrDeclineClaimSchema,
  type CreateClaimInput,
  createClaimSchema,
  type MyClaimsQuery,
  myClaimsQuerySchema,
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
