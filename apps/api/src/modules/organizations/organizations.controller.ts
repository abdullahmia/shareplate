import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { type AuthenticatedUser, ERROR_CODES, MAX_DOCUMENT_SIZE_BYTES } from '@shareplate/common';
import {
  type CreateOrganizationInput,
  createOrganizationSchema,
  type UpdateOrganizationInput,
  updateOrganizationSchema,
  uploadOrganizationDocumentSchema,
} from '@shareplate/validations';
import type { FastifyRequest } from 'fastify';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { type DocumentUpload, OrganizationsService } from './organizations.service';

@ApiTags('Organizations')
@ApiBearerAuth()
@Roles('recipient', 'donor')
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Post()
  @ApiOperation({ summary: 'Submit organization verification details (FR-09, FR-13)' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createOrganizationSchema)) body: CreateOrganizationInput,
  ) {
    return this.organizationsService.createOrganization(user, body);
  }

  @Get('me')
  @ApiOperation({
    summary: 'Get my organization, verification status, admin feedback and documents',
  })
  async getMine(@CurrentUser() user: AuthenticatedUser) {
    return this.organizationsService.getMyOrganization(user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update organization details and resubmit for review (FR-09)' })
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) organizationId: string,
    @Body(new ZodValidationPipe(updateOrganizationSchema)) body: UpdateOrganizationInput,
  ) {
    return this.organizationsService.updateOrganization(user, organizationId, body);
  }

  @Post(':id/documents')
  @Throttle({ default: { limit: 20, ttl: 600000 } })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['documentType', 'file'],
      properties: {
        documentType: { type: 'string', example: 'registration_certificate' },
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOperation({
    summary: 'Upload a PDF/JPG/PNG verification document up to 10 MB (FR-09, NFR-10)',
  })
  async uploadDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) organizationId: string,
    @Req() request: FastifyRequest,
  ) {
    const upload = await this.readDocumentUpload(request);
    return this.organizationsService.uploadDocument(user, organizationId, upload);
  }

  private async readDocumentUpload(request: FastifyRequest): Promise<DocumentUpload> {
    if (!request.isMultipart()) {
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: 'Expected a multipart/form-data upload',
      });
    }

    const fields: Record<string, unknown> = {};
    let file: { fileName: string; buffer: Buffer } | null = null;

    try {
      const parts = request.parts({ limits: { fileSize: MAX_DOCUMENT_SIZE_BYTES, files: 1 } });
      for await (const part of parts) {
        if (part.type === 'file') {
          file = { fileName: part.filename, buffer: await part.toBuffer() };
        } else {
          fields[part.fieldname] = part.value;
        }
      }
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'FST_REQ_FILE_TOO_LARGE') {
        throw new BadRequestException({
          errorCode: ERROR_CODES.FILE_TOO_LARGE,
          message: 'File size exceeds maximum limit of 10 MB',
        });
      }
      if (code?.startsWith('FST_')) {
        throw new BadRequestException({
          errorCode: ERROR_CODES.VALIDATION_ERROR,
          message: (error as Error).message,
        });
      }
      throw error;
    }

    if (!file) {
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: 'A document file is required',
        details: { file: ['A document file is required'] },
      });
    }

    const { documentType } = new ZodValidationPipe(uploadOrganizationDocumentSchema).transform(
      fields,
    );
    return { documentType, ...file };
  }
}
