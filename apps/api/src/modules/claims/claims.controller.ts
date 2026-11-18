import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '@shareplate/common';
import { type CreateClaimInput, createClaimSchema } from '@shareplate/validations';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { VerifiedRecipientGuard } from '../../common/guards/verified-recipient.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ClaimsService } from './claims.service';

@ApiTags('Claims')
@ApiBearerAuth()
@Controller('claims')
export class ClaimsController {
  constructor(private readonly claimsService: ClaimsService) {}

  @Post()
  @Roles('recipient')
  @UseGuards(VerifiedRecipientGuard)
  @ApiOperation({ summary: 'Submit a claim for a food listing (FR-11, FR-24)' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createClaimSchema)) body: CreateClaimInput,
  ) {
    return this.claimsService.createClaim(user, body);
  }
}
