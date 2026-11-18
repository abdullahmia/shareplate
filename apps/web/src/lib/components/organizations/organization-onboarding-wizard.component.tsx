'use client';

import type { OrganizationDocumentType, OrganizationRole } from '@shareplate/common';
import type { CreateOrganizationInput } from '@shareplate/validations';
import * as React from 'react';
import { DetailList } from '@/lib/components/common/detail-list.component';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormSection } from '@/lib/components/common/form-section.component';
import { ORGANIZATION_TYPE_LABELS } from '@/lib/constants/organizations.constants';
import {
  type SubmitOrganizationResult,
  useSubmitOrganization,
} from '@/lib/services/organizations/use-submit-organization.service';
import { Button } from '@/lib/ui/button.ui';
import { cn } from '@/lib/utils/cn.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { DocumentDropzone } from './document-dropzone.component';
import { DocumentList } from './document-list.component';
import { OrganizationDetailsForm } from './organization-details-form.component';

const STEPS = ['Organization Details', 'Documents', 'Review & Submit'] as const;

interface PendingDocument {
  key: string;
  documentType: OrganizationDocumentType;
  file: File;
}

export interface OrganizationOnboardingWizardProps {
  orgRole: OrganizationRole;
  onSubmitted: (result: SubmitOrganizationResult) => void;
}

/**
 * Multi-step onboarding: details, supporting documents, then review & submit (FR-09, FR-13).
 * Nothing is sent until the final step, so administrators only see complete submissions.
 */
export function OrganizationOnboardingWizard({
  orgRole,
  onSubmitted,
}: OrganizationOnboardingWizardProps) {
  const submitMutation = useSubmitOrganization();
  const [step, setStep] = React.useState(0);
  const [details, setDetails] = React.useState<CreateOrganizationInput | null>(null);
  const [documents, setDocuments] = React.useState<PendingDocument[]>([]);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const nextKey = React.useRef(0);

  const handleSubmit = async () => {
    if (!details) return;
    setErrorMsg(null);
    try {
      const result = await submitMutation.mutateAsync({
        details,
        documents: documents.map(({ documentType, file }) => ({ documentType, file })),
      });
      onSubmitted(result);
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Failed to submit your organization'));
    }
  };

  return (
    <div className="space-y-6">
      <ol aria-label="Verification steps" className="grid grid-cols-3 gap-2">
        {STEPS.map((label, idx) => (
          <li
            key={label}
            aria-current={idx === step ? 'step' : undefined}
            className={cn(
              'rounded-lg border px-3 py-2 text-xs font-medium sm:text-sm',
              idx === step && 'border-emerald-600 bg-emerald-50 text-emerald-800',
              idx < step && 'border-emerald-200 bg-white text-emerald-700',
              idx > step && 'border-slate-200 bg-white text-slate-500',
            )}
          >
            <span className="mr-1 font-semibold">{idx + 1}.</span>
            {label}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <OrganizationDetailsForm
          orgRole={orgRole}
          defaultValues={details ?? undefined}
          submitLabel="Continue to Documents"
          onSubmit={(values) => {
            setDetails(values);
            setStep(1);
          }}
        />
      )}

      {step === 1 && (
        <FormSection
          title="Supporting Documents"
          description={
            orgRole === 'recipient'
              ? 'Upload your registration certificate and any other proof of your organization (FR-09).'
              : 'Upload your trade license or another document proving your business (FR-13).'
          }
        >
          <DocumentDropzone
            id="onboarding-document"
            onFileSelected={(file, documentType) => {
              nextKey.current += 1;
              setDocuments((prev) => [
                ...prev,
                { key: String(nextKey.current), documentType, file },
              ]);
            }}
          />
          <DocumentList
            items={documents.map((doc) => ({
              key: doc.key,
              documentType: doc.documentType,
              fileName: doc.file.name,
              fileSizeBytes: doc.file.size,
            }))}
            onRemove={(key) => setDocuments((prev) => prev.filter((doc) => doc.key !== key))}
            emptyMessage="Add at least one document to continue."
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setStep(0)}>
              Back
            </Button>
            <Button disabled={documents.length === 0} onClick={() => setStep(2)}>
              Review Submission
            </Button>
          </div>
        </FormSection>
      )}

      {step === 2 && details && (
        <FormSection
          title="Review & Submit"
          description="Check your details. An administrator will review them and notify you of the decision."
        >
          <FormAlert variant="error" message={errorMsg} />
          <DetailList
            items={[
              { label: 'Name', value: details.name },
              { label: 'Type', value: ORGANIZATION_TYPE_LABELS[details.orgType] },
              { label: 'Registration Number', value: details.registrationNumber },
              { label: 'Contact Person', value: details.contactPersonName },
              { label: 'Contact Phone', value: details.contactPhone },
              { label: 'Address', value: details.addressLine },
              ...(details.estimatedBeneficiaries
                ? [{ label: 'Estimated Beneficiaries', value: details.estimatedBeneficiaries }]
                : []),
            ]}
          />
          <DocumentList
            items={documents.map((doc) => ({
              key: doc.key,
              documentType: doc.documentType,
              fileName: doc.file.name,
              fileSizeBytes: doc.file.size,
            }))}
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              disabled={submitMutation.isPending}
              onClick={() => setStep(1)}
            >
              Back
            </Button>
            <Button disabled={submitMutation.isPending} onClick={() => void handleSubmit()}>
              {submitMutation.isPending ? 'Submitting...' : 'Submit for Verification'}
            </Button>
          </div>
        </FormSection>
      )}
    </div>
  );
}
