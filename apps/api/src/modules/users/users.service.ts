import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@shareplate/common';
import type { UpdateProfileInput } from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class UsersService {
  constructor(private readonly databaseService: DatabaseService) {}

  async getMe(user: AuthenticatedUser) {
    return user;
  }

  async updateMe(user: AuthenticatedUser, input: UpdateProfileInput) {
    return {
      ...user,
      ...input,
      updatedAt: new Date().toISOString(),
    };
  }
}
