import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '@shareplate/common';
import { type CreateSearchAlertInput, createSearchAlertSchema } from '@shareplate/validations';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { SearchAlertsService } from './search-alerts.service';

@ApiTags('Search Alerts')
@ApiBearerAuth()
@Roles('recipient')
@Controller('search-alerts')
export class SearchAlertsController {
  constructor(private readonly searchAlertsService: SearchAlertsService) {}

  @Get()
  @ApiOperation({ summary: 'List my saved search alerts (FR-28)' })
  async list(@CurrentUser() user: AuthenticatedUser) {
    return this.searchAlertsService.listAlerts(user);
  }

  @Post()
  @ApiOperation({ summary: 'Save a search alert for new matching listings (FR-28)' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createSearchAlertSchema)) body: CreateSearchAlertInput,
  ) {
    return this.searchAlertsService.createAlert(user, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a saved search alert (FR-28)' })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) alertId: string,
  ) {
    return this.searchAlertsService.deleteAlert(user, alertId);
  }
}
