import * as React from 'react';
import { EmptyState } from '@/lib/components/common/empty-state.component';
import { PageHeader } from '@/lib/components/common/page-header.component';

export function DashboardPlaceholder({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} subtitle={subtitle} />
      <EmptyState title={title} description={subtitle} />
    </div>
  );
}
