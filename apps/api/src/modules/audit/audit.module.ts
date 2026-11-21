import { Global, Module } from '@nestjs/common';
import { AuditLogService } from './audit-log.service';

/** Global so every admin feature can record to the one audit trail (FR-56). */
@Global()
@Module({
  providers: [AuditLogService],
  exports: [AuditLogService],
})
export class AuditModule {}
