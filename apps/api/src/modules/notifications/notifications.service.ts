import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@shareplate/common';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class NotificationsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async listMyNotifications(user: AuthenticatedUser) {
    return {
      userId: user.id,
      items: [],
      unreadCount: 0,
    };
  }
}
