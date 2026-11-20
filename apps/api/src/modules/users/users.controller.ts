import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '@shareplate/common';
import {
  type DeactivateAccountInput,
  deactivateAccountSchema,
  type UpdateProfileInput,
  updateProfileSchema,
} from '@shareplate/validations';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user profile, private details, and preferences (FR-04, FR-05)' })
  async getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getMe(user);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update profile, contact details, address, and notification preferences (FR-05)' })
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) body: UpdateProfileInput,
  ) {
    return this.usersService.updateMe(user, body);
  }

  @Post('me/deactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Deactivate account and optionally request personal data deletion (FR-07, NFR-14)' })
  async deactivateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(deactivateAccountSchema)) body: DeactivateAccountInput,
  ) {
    return this.usersService.deactivateMe(user, body);
  }

  @Get(':id/public-profile')
  @ApiOperation({ summary: 'Public profile with rating average and completed handovers (FR-47)' })
  async publicProfile(@Param('id', new ParseUUIDPipe()) userId: string) {
    return this.usersService.getPublicProfile(userId);
  }
}
