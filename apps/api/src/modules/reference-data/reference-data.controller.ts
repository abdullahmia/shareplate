import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { ReferenceDataService } from './reference-data.service';

@ApiTags('Reference Data')
@Controller('reference-data')
export class ReferenceDataController {
  constructor(private readonly referenceDataService: ReferenceDataService) {}

  @Public()
  @Get()
  @ApiOperation({
    summary: 'Active food categories, allergen tags, measurement units and areas (FR-57)',
  })
  async getAll() {
    return this.referenceDataService.getActiveReferenceData();
  }
}
