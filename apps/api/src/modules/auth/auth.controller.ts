import { Body, Controller, HttpCode, HttpStatus, Post, UsePipes } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedUser } from '@shareplate/common';
import {
  type GoogleOAuthCallbackInput,
  googleOAuthCallbackSchema,
  type LoginInput,
  loginSchema,
  type PasswordResetConfirmInput,
  passwordResetConfirmSchema,
  type PasswordResetRequestInput,
  passwordResetRequestSchema,
  type RegisterInput,
  registerSchema,
  type ResendOtpInput,
  resendOtpSchema,
  type VerifyOtpInput,
  verifyOtpSchema,
} from '@shareplate/validations';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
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
  @ApiOperation({ summary: 'Register as Donor or Recipient Organization (FR-01, FR-02, NFR-13)' })
  async register(@Body() body: RegisterInput) {
    return this.authService.register(body);
  }

  @Public()
  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe(verifyOtpSchema))
  @ApiOperation({ summary: 'Verify 6-digit OTP and activate account (FR-02)' })
  async verifyOtp(@Body() body: VerifyOtpInput) {
    return this.authService.verifyOtp(body);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 600000 } })
  @Post('resend-otp')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe(resendOtpSchema))
  @ApiOperation({ summary: 'Resend verification OTP (FR-02, NFR-11: max 3 per 10 mins)' })
  async resendOtp(@Body() body: ResendOtpInput) {
    return this.authService.resendOtp(body);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe(loginSchema))
  @ApiOperation({ summary: 'Authenticate user with 5-attempt / 15-min lockout check (FR-03, FR-06)' })
  async login(@Body() body: LoginInput) {
    return this.authService.login(body);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Sign out and revoke session (FR-03)' })
  async logout(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.logout(user);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 600000 } })
  @Post('password-reset/request')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe(passwordResetRequestSchema))
  @ApiOperation({ summary: 'Request password reset link or OTP (FR-03, NFR-11)' })
  async requestPasswordReset(@Body() body: PasswordResetRequestInput) {
    return this.authService.requestPasswordReset(body);
  }

  @Public()
  @Post('password-reset/confirm')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe(passwordResetConfirmSchema))
  @ApiOperation({ summary: 'Confirm password reset with token/OTP and new password (FR-03)' })
  async confirmPasswordReset(@Body() body: PasswordResetConfirmInput) {
    return this.authService.confirmPasswordReset(body);
  }

  @Public()
  @Post('google/callback')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe(googleOAuthCallbackSchema))
  @ApiOperation({ summary: 'Provision or sign in user with Google OAuth (FR-08)' })
  async googleOAuthCallback(@Body() body: GoogleOAuthCallbackInput) {
    return this.authService.handleGoogleOAuthCallback(body);
  }
}
