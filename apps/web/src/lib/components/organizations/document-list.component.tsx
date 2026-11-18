import type { OrganizationDocumentType } from '@shareplate/common';
import { FileText } from 'lucide-react';
import * as React from 'react';
import { DOCUMENT_TYPE_LABELS } from '@/lib/constants/organizations.constants';
import { Button } from '@/lib/ui/button.ui';
import { formatFileSize } from '@/lib/utils/file-size.utils';

export interface DocumentListItem {
  key: string;
  documentType: OrganizationDocumentType;
  fileName: string;
  fileSizeBytes: number;
  note?: string;
}

export function DocumentList({
  items,
  onRemove,
  emptyMessage = 'No documents uploaded yet.',
}: {
  items: DocumentListItem[];
  onRemove?: (key: string) => void;
  emptyMessage?: string;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-slate-500">{emptyMessage}</p>;
  }

  return (
    <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200">
      {items.map((item) => (
        <li key={item.key} className="flex items-center justify-between gap-3 px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <FileText className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-900">{item.fileName}</p>
              <p className="text-xs text-slate-500">
                {DOCUMENT_TYPE_LABELS[item.documentType]} · {formatFileSize(item.fileSizeBytes)}
                {item.note && ` · ${item.note}`}
              </p>
            </div>
          </div>
          {onRemove && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Remove ${item.fileName}`}
              onClick={() => onRemove(item.key)}
            >
              Remove
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
