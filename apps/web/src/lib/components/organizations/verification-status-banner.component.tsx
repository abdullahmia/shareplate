'use client';

import type { OrganizationRole } from '@shareplate/common';
import Link from 'next/link';
import * as React from 'react';
import { ROUTES } from '@/lib/constants/routes.constants';
import type { Organization } from '@/lib/types/organizations.types';
import { cn } from '@/lib/utils/cn.utils';
import { VerifiedBadge } from './verified-badge.component';

export interface VerificationStatusBannerProps {
  organization: Pick<
    Organization,
    'name' | 'orgRole' | 'verificationStatus' | 'adminReviewReason'
  > | null;
  /** Role to assume when `organization` is `null` (defaults to `'recipient'`). */
  orgRole?: OrganizationRole;
  /** Shows a link to the verification page (hide when already on it). */
  showAction?: boolean;
  /** Id for the explanation text, so disabled controls can reference it via aria-describedby. */
  descriptionId?: string;
}

type BannerTone = 'info' | 'warning' | 'danger' | 'success';

const TONE_CLASSES: Record<BannerTone, string> = {
  info: 'border-sky-700/15 bg-sky-50/70 text-sky-950',
  warning: 'border-amber-700/20 bg-amber-50 text-amber-950',
  danger: 'border-red-700/15 bg-red-50 text-red-950',
  success: 'border-emerald-700/15 bg-emerald-50/60 text-emerald-950',
};

/**
 * Verification status for the current organization: Pending Review, More Information
 * Requested (with the administrator's exact note), Rejected or Approved (FR-11, UI-4).
 */
export function VerificationStatusBanner({
  organization,
  orgRole = 'recipient',
  showAction = true,
  descriptionId,
}: VerificationStatusBannerProps) {
  const effectiveRole = organization?.orgRole ?? orgRole;
  const isRecipient = effectiveRole === 'recipient';
  const restrictionNote = isRecipient
    ? ' You can browse listings, but claiming food stays disabled until your organization is approved.'
    : ' Posting surplus food stays disabled until your account is verified by an administrator.';

  let tone: BannerTone;
  let title: string;
  let message: string;
  let actionLabel: string | null = null;

  switch (organization?.verificationStatus) {
    case undefined:
      tone = 'info';
      title = 'Verification required';
      message = isRecipient
        ? `Submit your organization's registration details and documents for review.${restrictionNote}`
        : `Submit your donor details and documents for administrator review.${restrictionNote}`;
      actionLabel = 'Start verification';
      break;
    case 'pending':
      tone = 'warning';
      title = 'Pending review';
      message = `An administrator is reviewing "${organization.name}".${restrictionNote}`;
      break;
    case 'info_requested':
      tone = 'warning';
      title = 'More information requested';
      message = `An administrator needs more information before approving "${organization.name}".${restrictionNote}`;
      actionLabel = 'Update & Resubmit';
      break;
    case 'rejected':
      tone = 'danger';
      title = 'Verification rejected';
      message = `"${organization.name}" was not approved. You can update the details and resubmit.${restrictionNote}`;
      actionLabel = 'Update & Resubmit';
      break;
    case 'approved':
      tone = 'success';
      title = 'Organization verified';
      message = isRecipient
        ? `"${organization.name}" is approved. You can now claim food.`
        : `"${organization.name}" is approved. You can now post surplus food and show the Verified badge to recipients.`;
      break;
  }

  const reviewNote =
    organization &&
    (organization.verificationStatus === 'info_requested' ||
      organization.verificationStatus === 'rejected')
      ? organization.adminReviewReason
      : null;

  return (
    <section
      role="status"
      aria-label="Organization verification status"
      className={cn('rounded-xl border px-5 py-4', TONE_CLASSES[tone])}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h2 className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {title}
            {organization?.verificationStatus === 'approved' && (
              <VerifiedBadge orgRole={organization.orgRole} />
            )}
          </h2>
          <p id={descriptionId} className="text-sm">
            {message}
          </p>
          {reviewNote && (
            <blockquote className="mt-2 rounded-lg border border-current/20 bg-white/70 px-3 py-2 text-sm">
              <span className="block text-xs font-medium opacity-80">
                Administrator note
              </span>
              {reviewNote}
            </blockquote>
          )}
        </div>
        {showAction && actionLabel && (
          <Link
            href={ROUTES.VERIFICATION}
            className="inline-flex h-9 shrink-0 items-center rounded-lg bg-stone-900 px-3 text-sm font-medium text-white hover:bg-stone-800"
          >
            {actionLabel}
          </Link>
        )}
      </div>
    </section>
  );
}
