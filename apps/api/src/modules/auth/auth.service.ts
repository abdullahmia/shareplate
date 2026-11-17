import { Injectable } from '@nestjs/common';
import type { LoginInput, RegisterInput, VerifyOtpInput } from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class AuthService {
  constructor(private readonly databaseService: DatabaseService) {}

  async register(input: RegisterInput) {
    return {
      status: 'pending_verification',
      role: input.role,
      name: input.name,
      termsAcceptedAt: new Date().toISOString(),
    };
  }

  async verifyOtp(input: VerifyOtpInput) {
    return {
      identifier: input.identifier,
      verified: true,
    };
  }

  async login(input: LoginInput) {
    return {
      identifier: input.identifier,
      authenticated: true,
    };
  }
}
