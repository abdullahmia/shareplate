import {
  MAX_REPORT_EVIDENCE_PHOTOS,
  REPORT_CATEGORIES,
  RESOLUTION_ACTIONS,
} from '@shareplate/common';
import { z } from 'zod';

export const createReportSchema = z.object({
  targetType: z.enum(['user', 'listing', 'claim']),
  targetId: z.string().uuid(),
  category: z.enum(REPORT_CATEGORIES),
  description: z
    .string()
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(2000),
  evidencePhotos: z.array(z.string().url()).max(MAX_REPORT_EVIDENCE_PHOTOS).default([]),
});

export type CreateReportInput = z.infer<typeof createReportSchema>;

export const resolveReportSchema = z.object({
  status: z.enum(['resolved', 'dismissed']),
  resolutionAction: z.enum(RESOLUTION_ACTIONS),
  outcomeNotes: z.string().trim().min(5, 'Outcome notes are required').max(1000),
});

export type ResolveReportInput = z.infer<typeof resolveReportSchema>;
