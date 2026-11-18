import { Body, Controller, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '@shareplate/common';
import { type CreateRatingInput, createRatingSchema } from '@shareplate/validations';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { RatingsService } from './ratings.service';

@ApiTags('Ratings')
@ApiBearerAuth()
@Controller('ratings')
export class RatingsController {
  constructor(private readonly ratingsService: RatingsService) {}

  @Post('claims/:claimId')
  @ApiOperation({ summary: 'Rate counterparty of a completed handover (FR-43)' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('claimId') claimId: string,
    @Body(new ZodValidationPipe(createRatingSchema)) body: CreateRatingInput,
  ) {
    return this.ratingsService.createRating(user, claimId, body);
  }
}
