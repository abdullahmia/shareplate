import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '@shareplate/common';
import { type CreateRatingInput, createRatingSchema } from '@shareplate/validations';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { RatingsService } from './ratings.service';

@ApiTags('Ratings')
@ApiBearerAuth()
@Controller('claims')
export class RatingsController {
  constructor(private readonly ratingsService: RatingsService) {}

  @Post(':id/ratings')
  @Roles('donor', 'recipient')
  @ApiOperation({ summary: 'Rate the counterparty of a closed handover (FR-43, Sec 6.2)' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) claimId: string,
    @Body(new ZodValidationPipe(createRatingSchema)) body: CreateRatingInput,
  ) {
    return this.ratingsService.createRating(user, claimId, body);
  }
}
