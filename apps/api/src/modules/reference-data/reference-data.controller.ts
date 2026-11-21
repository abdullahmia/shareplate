import { Body, Controller, Get, Ip, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser, ReferenceDataType } from '@shareplate/common';
import {
  REFERENCE_DATA_SCHEMAS,
  type ReferenceDataInput,
  referenceDataTypeSchema,
} from '@shareplate/validations';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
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

/** Reference list management without code changes (FR-57, NFR-19). */
@ApiTags('Admin')
@ApiBearerAuth()
@Roles('admin')
@Controller('admin/reference-data')
export class AdminReferenceDataController {
  constructor(private readonly referenceDataService: ReferenceDataService) {}

  @Get()
  @ApiOperation({ summary: 'Every item of every list, including inactive ones, with usage (FR-57)' })
  async getAll() {
    return this.referenceDataService.getAllForAdmin();
  }

  @Post(':type')
  @ApiOperation({ summary: 'Add a category, allergen tag, unit or area; audited (FR-57, FR-56)' })
  async create(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('type', new ZodValidationPipe(referenceDataTypeSchema)) type: ReferenceDataType,
    @Body() body: unknown,
    @Ip() ipAddress: string,
  ) {
    const input = new ZodValidationPipe<unknown>(REFERENCE_DATA_SCHEMAS[type].create).transform(body);
    return this.referenceDataService.createItem(
      admin,
      type,
      input as ReferenceDataInput,
      ipAddress ?? null,
    );
  }

  @Patch(':type/:id')
  @ApiOperation({ summary: 'Edit or deactivate an item; audited with before/after (FR-57, FR-56)' })
  async update(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('type', new ZodValidationPipe(referenceDataTypeSchema)) type: ReferenceDataType,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
    @Ip() ipAddress: string,
  ) {
    const input = new ZodValidationPipe<unknown>(REFERENCE_DATA_SCHEMAS[type].update).transform(body);
    return this.referenceDataService.updateItem(
      admin,
      type,
      id,
      input as Partial<ReferenceDataInput>,
      ipAddress ?? null,
    );
  }
}
