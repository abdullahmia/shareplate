import { Body, Controller, HttpCode, HttpStatus, Inject, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CONTACT_RATE_LIMIT } from '@shareplate/common';
import { type ContactInquiryInput, contactInquirySchema } from '@shareplate/validations';
import { Public } from '../../common/decorators/public.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ContactService } from './contact.service';

@ApiTags('Public')
@Controller('public')
export class ContactController {
  // Explicit token: also resolvable where decorator metadata is not emitted (Vitest)
  constructor(@Inject(ContactService) private readonly contactService: ContactService) {}

  @Public()
  @Post('contact')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: CONTACT_RATE_LIMIT.LIMIT, ttl: CONTACT_RATE_LIMIT.TTL_MS } })
  @ApiOperation({
    summary: 'Send a message to Shareplat support from the Contact page, 3 per 15 min per IP (FR-58)',
  })
  async createInquiry(@Body(new ZodValidationPipe(contactInquirySchema)) body: ContactInquiryInput) {
    return this.contactService.createInquiry(body);
  }
}
