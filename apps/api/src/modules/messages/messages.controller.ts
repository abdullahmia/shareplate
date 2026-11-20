import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedUser } from '@shareplate/common';
import { type SendClaimMessageInput, sendClaimMessageSchema } from '@shareplate/validations';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { MessagesService } from './messages.service';

@ApiTags('Messages')
@ApiBearerAuth()
@Controller('claims/:id/messages')
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Get()
  @Roles('recipient', 'donor', 'admin')
  @ApiOperation({ summary: 'Chat history of a claim and whether it is open (FR-41)' })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) claimId: string,
  ) {
    return this.messagesService.listMessages(user, claimId);
  }

  @Post()
  @Roles('recipient', 'donor')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary: 'Send a message while accepted or within 24 hours of closure (FR-41)',
  })
  async send(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) claimId: string,
    @Body(new ZodValidationPipe(sendClaimMessageSchema)) body: SendClaimMessageInput,
  ) {
    return this.messagesService.sendMessage(user, claimId, body);
  }

  @Post('read')
  @HttpCode(HttpStatus.OK)
  @Roles('recipient', 'donor')
  @ApiOperation({ summary: "Mark the other party's messages as read (FR-41)" })
  async read(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) claimId: string,
  ) {
    return this.messagesService.markRead(user, claimId);
  }
}
