'use client';

import type { VerificationDecision } from '@shareplate/common';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { DetailList } from '@/lib/components/common/detail-list.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormSection } from '@/lib/components/common/form-section.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { VerifiedBadge } from '@/lib/components/organizations/verified-badge.component';
import {
  DOCUMENT_TYPE_LABELS,
  ORGANIZATION_TYPE_LABELS,
  VERIFICATION_STATUS_META,
} from '@/lib/constants/organizations.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useGetVerificationDetail } from '@/lib/services/admin/use-get-verification-detail.service';
import { useUiStore } from '@/lib/stores/ui.store';
import type { VerificationDetail } from '@/lib/types/organizations.types';
import { Badge } from '@/lib/ui/badge.ui';
import { Button } from '@/lib/ui/button.ui';
import { cn } from '@/lib/utils/cn.utils';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { formatFileSize } from '@/lib/utils/file-size.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { VerificationDecisionDialog } from './verification-decision-dialog.component';

type ReviewDocument = VerificationDetail['documents'][number];

function DocumentPreview({ document }: { document: ReviewDocument | undefined }) {
  if (!document) {
    return <p className="text-sm text-stone-500">No documents were uploaded.</p>;
  }
  if (document.purgedAt) {
    return (
      <p className="text-sm text-stone-500">
        This document was deleted after its 1-year retention period (Sec 6.3).
      </p>
    );
  }
  if (!document.signedUrl) {
    return (
      <p role="alert" className="text-sm text-red-700">
        A secure link could not be generated for this document. Reload to try again.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {document.mimeType === 'application/pdf' ? (
        <iframe
          title={`Preview of ${document.fileName}`}
          src={document.signedUrl}
          className="h-[65vh] w-full rounded-lg border border-stone-200 bg-stone-50"
        />
      ) : (
        <img
          src={document.signedUrl}
          alt={`${DOCUMENT_TYPE_LABELS[document.documentType]}: ${document.fileName}`}
          className="max-h-[65vh] w-full rounded-lg border border-stone-200 bg-stone-50 object-contain"
        />
      )}
      <a
        href={document.signedUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="text-xs font-medium text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900"
      >
        Open in a new tab (link expires in 15 minutes)
      </a>
    </div>
  );
}

/**
 * Admin review of one organization: details, embedded document viewer using short-lived
 * signed URLs, and Approve / Request Info / Reject actions (FR-10, NFR-12).
 */
export function VerificationReview({ organizationId }: { organizationId: string }) {
  const locale = useUiStore((s) => s.locale);
  const { data, isLoading, isError, error, refetch } = useGetVerificationDetail(organizationId);
  const [selectedDocId, setSelectedDocId] = React.useState<string | null>(null);
  const [decision, setDecision] = React.useState<VerificationDecision | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  if (isLoading) return <LoadingSkeleton rows={6} />;
  if (isError || !data) {
    return (
      <ErrorState
        message={extractFormErrorMessage(error, 'Could not load this organization')}
        onRetry={() => void refetch()}
      />
    );
  }

  const statusMeta = VERIFICATION_STATUS_META[data.verificationStatus];
  const selectedDocument =
    data.documents.find((doc) => doc.id === selectedDocId) ?? data.documents[0];

  return (
    <div className="space-y-6">
      <Link
        href={ROUTES.ADMIN.VERIFICATIONS}
        className="inline-flex items-center gap-1.5 rounded-sm text-sm text-stone-600 transition-colors duration-150 ease-calm hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
      >
        <ArrowLeft aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
        Back to verification queue
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-medium tracking-tight text-stone-900">{data.name}</h1>
            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
            {data.verifiedBadge && <VerifiedBadge orgRole={data.orgRole} />}
          </div>
          <p className="mt-1 text-sm text-stone-600">
            {ORGANIZATION_TYPE_LABELS[data.orgType]} ·{' '}
            {data.orgRole === 'recipient' ? 'Recipient organization' : 'Business donor'} · Submitted{' '}
            {formatLocalDateTime(data.createdAt, locale)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setDecision('approved')}>Approve</Button>
          <Button variant="outline" onClick={() => setDecision('info_requested')}>
            Request info
          </Button>
          <Button variant="destructive" onClick={() => setDecision('rejected')}>
            Reject
          </Button>
        </div>
      </div>

      <FormAlert variant="success" message={successMsg} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-2">
          <FormSection title="Organization details">
            <DetailList
              items={[
                { label: 'Registration number', value: data.registrationNumber },
                { label: 'Contact person', value: data.contactPersonName },
                { label: 'Contact phone', value: data.contactPhone },
                { label: 'Address', value: data.addressLine },
                ...(data.estimatedBeneficiaries
                  ? [{ label: 'Estimated beneficiaries', value: data.estimatedBeneficiaries }]
                  : []),
              ]}
            />
          </FormSection>

          {data.owner && (
            <FormSection title="Submitted by">
              <DetailList
                items={[
                  { label: 'Name', value: data.owner.name },
                  { label: 'Email', value: data.owner.email ?? '—' },
                  { label: 'Phone', value: data.owner.phone ?? '—' },
                  { label: 'Account status', value: data.owner.status },
                ]}
              />
            </FormSection>
          )}

          {data.reviewedAt && (
            <FormSection title="Last decision">
              <DetailList
                items={[
                  { label: 'Decision', value: statusMeta.label },
                  { label: 'Reviewed', value: formatLocalDateTime(data.reviewedAt, locale) },
                  { label: 'Reason', value: data.adminReviewReason ?? '—' },
                ]}
              />
            </FormSection>
          )}
        </div>

        <div className="lg:col-span-3">
          <FormSection title={`Documents (${data.documents.length})`}>
            {data.documents.length > 1 && (
              <div role="group" aria-label="Uploaded documents" className="flex flex-wrap gap-2">
                {data.documents.map((doc) => {
                  const active = doc.id === selectedDocument?.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedDocId(doc.id)}
                      className={cn(
                        'rounded-lg border px-3 py-1.5 text-left text-xs',
                        active
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50',
                      )}
                    >
                      <span className="block font-medium">
                        {DOCUMENT_TYPE_LABELS[doc.documentType]}
                      </span>
                      <span className="text-stone-500">
                        {doc.fileName} · {formatFileSize(doc.fileSizeBytes)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            <DocumentPreview document={selectedDocument} />
          </FormSection>
        </div>
      </div>

      <VerificationDecisionDialog
        organizationId={data.id}
        organizationName={data.name}
        decision={decision}
        onOpenChange={(open) => {
          if (!open) setDecision(null);
        }}
        onDecided={() => setSuccessMsg('Decision recorded and the organization has been notified.')}
      />
    </div>
  );
}
