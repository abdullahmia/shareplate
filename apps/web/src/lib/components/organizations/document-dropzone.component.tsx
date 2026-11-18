'use client';

import {
  ORGANIZATION_DOCUMENT_TYPES,
  type OrganizationDocumentType,
  validateUploadedFile,
} from '@shareplate/common';
import { Upload } from 'lucide-react';
import * as React from 'react';
import { FormSelectField } from '@/lib/components/common/form-select-field.component';
import {
  DOCUMENT_ACCEPT_ATTRIBUTE,
  DOCUMENT_TYPE_LABELS,
} from '@/lib/constants/organizations.constants';
import { cn } from '@/lib/utils/cn.utils';

export interface DocumentDropzoneProps {
  id: string;
  onFileSelected: (file: File, documentType: OrganizationDocumentType) => void;
  disabled?: boolean;
  busyLabel?: string;
}

/**
 * Drag-and-drop (or click/keyboard) picker for one verification document with a document
 * type selector. Rejects non PDF/JPG/PNG files and files over 10 MB before upload (NFR-10).
 */
export function DocumentDropzone({
  id,
  onFileSelected,
  disabled,
  busyLabel,
}: DocumentDropzoneProps) {
  const [documentType, setDocumentType] = React.useState<OrganizationDocumentType>(
    'registration_certificate',
  );
  const [isDragging, setIsDragging] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const inputId = `${id}-file`;

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const check = validateUploadedFile({ mimeType: file.type, sizeBytes: file.size }, 'document');
    if (!check.valid) {
      setError(check.message ?? 'This file cannot be uploaded');
      return;
    }
    setError(null);
    onFileSelected(file, documentType);
  };

  return (
    <div className="space-y-3">
      <FormSelectField
        id={`${id}-type`}
        label="Document type"
        value={documentType}
        disabled={disabled}
        onChange={(e) => setDocumentType(e.target.value as OrganizationDocumentType)}
        options={ORGANIZATION_DOCUMENT_TYPES.map((type) => ({
          value: type,
          label: DOCUMENT_TYPE_LABELS[type],
        }))}
      />

      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (!disabled) handleFile(e.dataTransfer.files[0]);
        }}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center text-sm transition-colors focus-within:ring-2 focus-within:ring-emerald-600',
          isDragging
            ? 'border-emerald-500 bg-emerald-50'
            : 'border-slate-300 bg-slate-50 hover:bg-slate-100',
          disabled && 'cursor-not-allowed opacity-60',
        )}
      >
        <Upload className="h-6 w-6 text-slate-500" aria-hidden="true" />
        <span className="font-medium text-slate-800">
          {busyLabel ?? 'Drag & drop a file here, or click to browse'}
        </span>
        <span className="text-xs text-slate-500">PDF, JPG or PNG — up to 10 MB</span>
        <input
          id={inputId}
          type="file"
          accept={DOCUMENT_ACCEPT_ATTRIBUTE}
          disabled={disabled}
          className="sr-only"
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </label>

      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
