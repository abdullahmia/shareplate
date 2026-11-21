import * as React from 'react';
import { AuditLogExplorer } from '@/lib/components/admin/audit-log-explorer.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';

export default function AdminAuditLogsPage() {
  return (
    <React.Suspense fallback={<LoadingSkeleton rows={8} />}>
      <AuditLogExplorer />
    </React.Suspense>
  );
}
