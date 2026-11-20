import * as React from 'react';
import { ReportReview } from '@/lib/components/admin/report-review.component';

export default async function AdminReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReportReview reportId={id} />;
}
