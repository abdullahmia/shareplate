import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '@shareplate/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { ImpactService } from './impact.service';

@ApiTags('Impact')
@Controller('impact')
export class ImpactController {
  constructor(private readonly impactService: ImpactService) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'Get public aggregate impact statistics (FR-52)' })
  async getPublicStats() {
    return this.impactService.getPublicStats();
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user impact totals and history (FR-49)' })
  async getMyStats(@CurrentUser() user: AuthenticatedUser) {
    return this.impactService.getMyStats(user);
  }
}
