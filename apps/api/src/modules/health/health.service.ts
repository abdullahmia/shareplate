import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class HealthService {
  constructor(private readonly databaseService: DatabaseService) {}

  async getStatus() {
    const db = await this.databaseService.checkHealth();
    return {
      status: 'ok',
      service: 'shareplate-api',
      version: '1.0.0',
      database: db.status,
      latencyMs: db.latencyMs,
      timestamp: new Date().toISOString(),
    };
  }
}
