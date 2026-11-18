'use client';

import * as React from 'react';
import { DetailList } from '@/lib/components/common/detail-list.component';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormSection } from '@/lib/components/common/form-section.component';
import { ORGANIZATION_TYPE_LABELS } from '@/lib/constants/organizations.constants';
import { useUpdateOrganization } from '@/lib/services/organizations/use-update-organization.service';
import { useUploadOrganizationDocument } from '@/lib/services/organizations/use-upload-organization-document.service';
import { useUiStore } from '@/lib/stores/ui.store';
import type { MyOrganization } from '@/lib/types/organizations.types';
import { Button } from '@/lib/ui/button.ui';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { DocumentDropzone } from './document-dropzone.component';
import { DocumentList } from './document-list.component';
import { OrganizationDetailsForm } from './organization-details-form.component';
import { VerificationStatusBanner } from './verification-status-banner.component';
import { VerifiedBadge } from './verified-badge.component';

/**
 * Current organization's verification status, details and documents. While under review or
 * after a request for information/rejection, members can add documents and the owner can
 * update details and resubmit (FR-09, FR-10).
 */
export function OrganizationStatusView({ organization }: { organization: MyOrganization }) {
  const locale = useUiStore((s) => s.locale);
  const updateMutation = useUpdateOrganization(organization.id);
  const uploadMutation = useUploadOrganizationDocument();
  const [isEditing, setIsEditing] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  const status = organization.verificationStatus;
  const canUpload = status !== 'approved';
  const canResubmit =
    organization.memberRole === 'owner' && (status === 'info_requested' || status === 'rejected');

  const showResult = (error: string | null, success: string | null) => {
    setErrorMsg(error);
    setSuccessMsg(success);
  };

  return (
    <div className="space-y-6">
      <VerificationStatusBanner organization={organization} showAction={false} />
      <FormAlert variant="error" message={errorMsg} />
      <FormAlert variant="success" message={successMsg} />

      {isEditing ? (
        <OrganizationDetailsForm
          orgRole={organization.orgRole}
          defaultValues={{
            name: organization.name,
            orgType: organization.orgType,
            registrationNumber: organization.registrationNumber,
            contactPersonName: organization.contactPersonName,
            contactPhone: organization.contactPhone,
            addressLine: organization.addressLine,
            estimatedBeneficiaries: organization.estimatedBeneficiaries ?? undefined,
          }}
          submitLabel={updateMutation.isPending ? 'Resubmitting...' : 'Save & Resubmit for Review'}
          isSubmitting={updateMutation.isPending}
          onSubmit={async ({ orgRole: _orgRole, ...values }) => {
            try {
              await updateMutation.mutateAsync(values);
              setIsEditing(false);
              showResult(null, 'Your organization has been resubmitted for review.');
            } catch (err) {
              showResult(extractFormErrorMessage(err, 'Failed to resubmit'), null);
            }
          }}
          secondaryAction={
            <Button variant="outline" onClick={() => setIsEditing(false)}>
              Cancel
            </Button>
          }
        />
      ) : (
        <FormSection title="Submitted Details">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold text-slate-900">{organization.name}</h3>
            {organization.verifiedBadge && <VerifiedBadge orgRole={organization.orgRole} />}
          </div>
          <DetailList
            items={[
              { label: 'Type', value: ORGANIZATION_TYPE_LABELS[organization.orgType] },
              { label: 'Registration Number', value: organization.registrationNumber },
              { label: 'Contact Person', value: organization.contactPersonName },
              { label: 'Contact Phone', value: organization.contactPhone },
              { label: 'Address', value: organization.addressLine },
              { label: 'Submitted', value: formatLocalDateTime(organization.createdAt, locale) },
              ...(organization.reviewedAt
                ? [
                    {
                      label: 'Last Reviewed',
                      value: formatLocalDateTime(organization.reviewedAt, locale),
                    },
                  ]
                : []),
            ]}
          />
          {canResubmit && (
            <div className="flex justify-end">
              <Button onClick={() => setIsEditing(true)}>Update &amp; Resubmit</Button>
            </div>
          )}
        </FormSection>
      )}

      <FormSection
        title="Supporting Documents"
        description="Stored privately; visible only to your organization and Shareplat administrators (NFR-12)."
      >
        <DocumentList
          items={organization.documents.map((doc) => ({
            key: doc.id,
            documentType: doc.documentType,
            fileName: doc.fileName,
            fileSizeBytes: doc.fileSizeBytes,
            note: doc.purgedAt
              ? 'Deleted after the retention period'
              : `Uploaded ${formatLocalDateTime(doc.createdAt, locale)}`,
          }))}
        />
        {canUpload && (
          <DocumentDropzone
            id="status-document"
            disabled={uploadMutation.isPending}
            busyLabel={uploadMutation.isPending ? 'Uploading...' : undefined}
            onFileSelected={async (file, documentType) => {
              try {
                await uploadMutation.mutateAsync({
                  organizationId: organization.id,
                  documentType,
                  file,
                });
                showResult(
                  null,
                  canResubmit
                    ? `"${file.name}" uploaded. Resubmit when you have added everything requested.`
                    : `"${file.name}" uploaded.`,
                );
              } catch (err) {
                showResult(extractFormErrorMessage(err, 'Upload failed'), null);
              }
            }}
          />
        )}
      </FormSection>
    </div>
  );
}
