'use client';

import { Star } from 'lucide-react';
import * as React from 'react';
import { EmptyState } from '@/lib/components/common/empty-state.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { VerifiedBadge } from '@/lib/components/organizations/verified-badge.component';
import { ReportButton } from '@/lib/components/reports/report-issue-dialog.component';
import { useGetPublicProfile } from '@/lib/services/reports/use-reports.service';
import { useSessionStore } from '@/lib/stores/session.store';
import { useUiStore } from '@/lib/stores/ui.store';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

/**
 * `/users/[id]`: name, organization and verified badge, average rating, completed handovers
 * and recent ratings (FR-47), with "Report User" (FR-45). Contact details stay private.
 */
export function PublicProfileCard({ userId }: { userId: string }) {
  const locale = useUiStore((s) => s.locale);
  const viewer = useSessionStore((s) => s.user);
  const { data: profile, isLoading, isError, error, refetch } = useGetPublicProfile(userId);

  if (isLoading) return <LoadingSkeleton rows={4} />;
  if (isError || !profile) {
    return <ErrorState message={extractFormErrorMessage(error, 'Could not load this profile')} onRetry={() => void refetch()} />;
  }

  const displayName = profile.organization?.name ?? profile.name;
  const { averageRating, ratingCount, completedHandovers } = profile.stats;
  const canReport = viewer && viewer.id !== profile.id && viewer.role !== 'admin';

  return (
    <div className="space-y-6">
      <section aria-labelledby="profile-name" className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 id="profile-name" className="flex flex-wrap items-center gap-2 text-xl font-semibold text-slate-900">
              {displayName}
              {profile.organization?.verified && <VerifiedBadge orgRole={profile.role === 'recipient' ? 'recipient' : 'donor'} />}
            </h1>
            <p className="text-sm text-slate-600">
              {profile.role === 'recipient' ? 'Recipient organization' : 'Food donor'}
              {profile.organization && profile.organization.name !== profile.name ? ` · ${profile.name}` : ''}
              {' · '}Member since {formatLocalDateTime(profile.memberSince, locale).split(',')[0]}
            </p>
            {!profile.available && (
              <p className="text-sm font-medium text-amber-800">This account is currently not active.</p>
            )}
          </div>
          {canReport && (
            <ReportButton
              target={{ type: 'user', id: profile.id, label: displayName }}
              label="Report User"
            />
          )}
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:max-w-md">
          <div className="rounded-lg bg-slate-50 p-3">
            <dt className="text-xs font-medium text-slate-500">Average rating</dt>
            <dd className="mt-1 flex items-center gap-1 text-lg font-semibold text-slate-900">
              {averageRating !== null ? (
                <>
                  {averageRating.toFixed(1)}
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                  <span className="text-sm font-normal text-slate-600">({ratingCount})</span>
                </>
              ) : (
                <span className="text-sm font-normal text-slate-600">No ratings yet</span>
              )}
            </dd>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <dt className="text-xs font-medium text-slate-500">Completed handovers</dt>
            <dd className="mt-1 text-lg font-semibold text-slate-900">{completedHandovers}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="recent-ratings" className="space-y-3 rounded-xl border border-slate-200 bg-white p-6">
        <h2 id="recent-ratings" className="text-base font-semibold text-slate-900">
          Recent ratings
        </h2>
        {profile.recentRatings.length === 0 ? (
          <EmptyState title="No ratings yet" description="Ratings appear after completed handovers." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {profile.recentRatings.map((rating, index) => (
              <li key={`${rating.createdAt}-${index}`} className="space-y-1 py-3">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <span aria-label={`${rating.score} out of 5 stars`} className="inline-flex">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        aria-hidden="true"
                        className={n <= rating.score ? 'h-4 w-4 fill-amber-400 text-amber-400' : 'h-4 w-4 text-slate-300'}
                      />
                    ))}
                  </span>
                  <span className="font-medium text-slate-900">{rating.raterName}</span>
                  <span className="text-xs text-slate-500">{formatLocalDateTime(rating.createdAt, locale)}</span>
                </p>
                {rating.comment && <p className="text-sm text-slate-700">“{rating.comment}”</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
