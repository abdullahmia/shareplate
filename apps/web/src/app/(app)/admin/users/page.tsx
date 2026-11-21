import * as React from 'react';
import { UserDirectory } from '@/lib/components/admin/user-directory.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';

export default function AdminUsersPage() {
  return (
    <React.Suspense fallback={<LoadingSkeleton rows={6} />}>
      <UserDirectory />
    </React.Suspense>
  );
}
