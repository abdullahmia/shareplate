import { Body, Controller, Post, UsePipes } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  LoginInput,
  loginSchema,
  RegisterInput,
  registerSchema,
  VerifyOtpInput,
  verifyOtpSchema,
} from '@shareplate/validations';
import { Public } from '../../common/decorators/public.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthService } from './auth.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  @UsePipes(new ZodValidationPipe(registerSchema))
  @ApiOperation({ summary: 'Register as Donor or Recipient Organization (FR-01)' })
  async register(@Body() body: RegisterInput) {
    return this.authService.register(body);
  }

  @Public()
  @Post('verify-otp')
  @UsePipes(new ZodValidationPipe(verifyOtpSchema))
  @ApiOperation({ summary: 'Verify Email or Phone OTP (FR-02)' })
  async verifyOtp(@Body() body: VerifyOtpInput) {
    return this.authService.verifyOtp(body);
  }

  @Public()
  @Post('login')
  @UsePipes(new ZodValidationPipe(loginSchema))
  @ApiOperation({ summary: 'Authenticate user (FR-03)' })
  async login(@Body() body: LoginInput) {
    return this.authService.login(body);
  }
}
