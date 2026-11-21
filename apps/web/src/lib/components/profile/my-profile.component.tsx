'use client';

import * as React from 'react';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { Button } from '@/lib/ui/button.ui';
import { DeactivateAccountDialog } from './deactivate-account-dialog.component';
import { MyProfileForm } from './my-profile-form.component';

export function MyProfile() {
  const [deactivateOpen, setDeactivateOpen] = React.useState(false);

  return (
    <div className="space-y-8">
      <PageHeader
        title="My profile and account settings"
        subtitle="Manage your profile, private address, notification preferences, and account privacy."
      />

      <MyProfileForm />

      <section className="rounded-xl border border-red-200 bg-red-50/50 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-medium text-red-900">
              Deactivate account and delete data
            </h2>
            <p className="mt-0.5 text-xs text-red-700">
              Temporarily deactivate your account or request permanent anonymization of your
              personal data within 30 days.
            </p>
          </div>
          <Button variant="destructive" size="sm" onClick={() => setDeactivateOpen(true)}>
            Deactivate account
          </Button>
        </div>
      </section>

      <DeactivateAccountDialog open={deactivateOpen} onOpenChange={setDeactivateOpen} />
    </div>
  );
}
