import { Controller, Get, Header, Query, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { type AuthenticatedUser, PUBLIC_IMPACT_CACHE_TTL_SECONDS } from '@shareplate/common';
import {
  type ImpactQuery,
  impactQuerySchema,
  type ImpactReceiptQuery,
  impactReceiptQuerySchema,
} from '@shareplate/validations';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ImpactService } from './impact.service';

@ApiTags('Impact')
@Controller('impact')
export class ImpactController {
  constructor(private readonly impactService: ImpactService) {}

  @Public()
  @Get('public')
  @Header('Cache-Control', `public, max-age=${PUBLIC_IMPACT_CACHE_TTL_SECONDS}`)
  @ApiOperation({ summary: 'Platform-wide impact totals for the home page, cached 5 minutes (FR-52)' })
  async getPublicStats() {
    return this.impactService.getPublicStats();
  }

  @Get('me')
  @ApiBearerAuth()
  @Roles('donor', 'recipient')
  @ApiOperation({
    summary: 'Own impact totals, monthly chart and handover history for a date range (FR-48, FR-49)',
  })
  async getMyStats(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(impactQuerySchema)) query: ImpactQuery,
  ) {
    return this.impactService.getMyStats(user, query);
  }

  @Get('me/receipt.pdf')
  @ApiBearerAuth()
  @Roles('donor')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Header('Cache-Control', 'private, no-store')
  @ApiProduces('application/pdf')
  @ApiOperation({ summary: 'Download a donation summary PDF for ?from=YYYY-MM-DD&to=YYYY-MM-DD (FR-51)' })
  async getReceipt(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(impactReceiptQuerySchema)) query: ImpactReceiptQuery,
  ) {
    const { pdf, filename } = await this.impactService.getDonationSummaryPdf(user, query);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="${filename}"`,
      length: pdf.length,
    });
  }
}
