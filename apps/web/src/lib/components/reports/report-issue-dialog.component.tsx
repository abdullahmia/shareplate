'use client';

import {
  MAX_REPORT_EVIDENCE_PHOTOS,
  REPORT_CATEGORIES,
  REPORT_CATEGORY_TARGETS,
  type ReportCategory,
} from '@shareplate/common';
import { createReportSchema } from '@shareplate/validations';
import { ImagePlus, X } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextareaField } from '@/lib/components/common/form-textarea-field.component';
import { REPORT_CATEGORY_LABELS } from '@/lib/constants/reports.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useCreateReport, useUploadReportEvidence } from '@/lib/services/reports/use-reports.service';
import { useSessionStore } from '@/lib/stores/session.store';
import type { ReportTarget, UploadedEvidence } from '@/lib/types/reports.types';
import { Button } from '@/lib/ui/button.ui';
import { Dialog } from '@/lib/ui/dialog.ui';
import { Label } from '@/lib/ui/label.ui';
import { Select } from '@/lib/ui/select.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

/** Categories that fit the target; food problems are for recipients only (FR-44). */
export function reportCategoriesFor(target: ReportTarget['type'], role: string | undefined): ReportCategory[] {
  return REPORT_CATEGORIES.filter(
    (category) =>
      REPORT_CATEGORY_TARGETS[category].includes(target) &&
      (category !== 'food_safety_or_quality' || role === 'recipient'),
  );
}

export interface ReportIssueDialogProps {
  target: ReportTarget;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultCategory?: ReportCategory;
}

/**
 * Report a food quality or safety problem with photos (FR-44), a no-show, misconduct or an
 * inappropriate listing (FR-45). Photos go to a private bucket that only admins can view.
 */
export function ReportIssueDialog({ target, open, onOpenChange, defaultCategory }: ReportIssueDialogProps) {
  const role = useSessionStore((s) => s.user?.role);
  const categories = reportCategoriesFor(target.type, role);
  const [category, setCategory] = React.useState<ReportCategory>(
    defaultCategory && categories.includes(defaultCategory) ? defaultCategory : categories[0]!,
  );
  const [description, setDescription] = React.useState('');
  const [photos, setPhotos] = React.useState<UploadedEvidence[]>([]);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [submitted, setSubmitted] = React.useState(false);
  const upload = useUploadReportEvidence();
  const create = useCreateReport();
  const fileInput = React.useRef<HTMLInputElement>(null);
  const isFood = category === 'food_safety_or_quality';

  const close = (next: boolean) => {
    if (!next) {
      setDescription('');
      setPhotos([]);
      setErrorMsg(null);
      setSubmitted(false);
    }
    onOpenChange(next);
  };

  const addPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    const room = MAX_REPORT_EVIDENCE_PHOTOS - photos.length;
    if (files.length > room) {
      setErrorMsg(`You can attach ${room} more photo${room === 1 ? '' : 's'}`);
      return;
    }
    try {
      const result = await upload.mutateAsync(Array.from(files));
      setPhotos((current) => [...current, ...result.photos]);
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Could not upload the photos'));
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    const parsed = createReportSchema.safeParse({
      targetType: target.type,
      targetId: target.id,
      category,
      description,
      evidencePhotos: photos.map((photo) => photo.path),
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Check the report details');
      return;
    }
    try {
      await create.mutateAsync(parsed.data);
      setSubmitted(true);
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Could not send your report'));
    }
  };

  return (
    <Dialog open={open} onOpenChange={close} title="Report a problem" description={`About: ${target.label}`}>
      {submitted ? (
        <div className="space-y-4">
          <FormAlert variant="success" message="Thank you. Your report was sent to the Shareplate team for review." />
          <p className="text-sm text-stone-600">
            You will be notified when it is reviewed.{' '}
            <Link href={ROUTES.MY_REPORTS} className="font-medium text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
              View my reports
            </Link>
          </p>
          <div className="flex justify-end">
            <Button onClick={() => close(false)}>Done</Button>
          </div>
        </div>
      ) : (
        <form method="post" onSubmit={(e) => void submit(e)} noValidate aria-label="Report a problem" className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="report-category">What happened?</Label>
            <Select id="report-category" value={category} onChange={(e) => setCategory(e.target.value as ReportCategory)}>
              {categories.map((value) => (
                <option key={value} value={value}>
                  {REPORT_CATEGORY_LABELS[value]}
                </option>
              ))}
            </Select>
          </div>
          <FormTextareaField
            id="report-description"
            label="Describe the problem"
            rows={4}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="space-y-2">
            <Label htmlFor="report-photos">
              Photos {isFood ? '(at least 1 required' : '(optional'}, up to {MAX_REPORT_EVIDENCE_PHOTOS}, max 5 MB each)
            </Label>
            {photos.length > 0 && (
              <ul aria-label="Attached photos" className="flex flex-wrap gap-2">
                {photos.map((photo, index) => (
                  <li key={photo.path} className="relative h-16 w-16 overflow-hidden rounded-lg border">
                    {photo.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
                      <img src={photo.previewUrl} alt={`Evidence photo ${index + 1}`} className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-xs text-stone-500">Photo {index + 1}</span>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove photo ${index + 1}`}
                      onClick={() => setPhotos((current) => current.filter((p) => p.path !== photo.path))}
                      className="absolute right-0.5 top-0.5 rounded-full bg-white/90 p-0.5 text-stone-700"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {photos.length < MAX_REPORT_EVIDENCE_PHOTOS && (
              <label
                htmlFor="report-photos"
                className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium text-stone-800 hover:bg-stone-50"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                {upload.isPending ? 'Uploading...' : 'Add photos'}
                <input
                  ref={fileInput}
                  id="report-photos"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={upload.isPending}
                  onChange={(e) => void addPhotos(e.target.files)}
                  className="sr-only"
                />
              </label>
            )}
            <p className="text-xs text-stone-500">Photos are private: only the Shareplate team can see them.</p>
          </div>
          <FormAlert variant="error" message={errorMsg} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={create.isPending || upload.isPending}>
              {create.isPending ? 'Sending...' : 'Send report'}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

/** A "Report" button that opens the dialog for a listing, claim or user. */
export function ReportButton({
  target,
  label = 'Report a problem',
  defaultCategory,
}: {
  target: ReportTarget;
  label?: string;
  defaultCategory?: ReportCategory;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" className="text-red-700 hover:bg-red-50" onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open && (
        <ReportIssueDialog target={target} open={open} onOpenChange={setOpen} defaultCategory={defaultCategory} />
      )}
    </>
  );
}
