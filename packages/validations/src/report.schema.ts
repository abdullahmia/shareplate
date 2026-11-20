import {
  MAX_REPORT_EVIDENCE_PHOTOS,
  REPORT_CATEGORIES,
  REPORT_CATEGORY_TARGETS,
  REPORT_STATUSES,
  REPORT_TARGET_TYPES,
  RESOLUTION_ACTIONS,
} from '@shareplate/common';
import { z } from 'zod';

/** An evidence object path returned by `POST /reports/evidence`: `<reporterId>/<uuid>.<ext>`. */
export const REPORT_EVIDENCE_PATH =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

/**
 * `POST /reports` (FR-44, FR-45). The category must fit the target, and a food quality or
 * safety report needs at least one photo.
 */
export const createReportSchema = z
  .object({
    targetType: z.enum(REPORT_TARGET_TYPES),
    targetId: z.string().uuid(),
    category: z.enum(REPORT_CATEGORIES),
    description: z
      .string()
      .trim()
      .min(10, 'Describe the problem in at least 10 characters')
      .max(2000),
    evidencePhotos: z
      .array(z.string().regex(REPORT_EVIDENCE_PATH, 'Upload photos through Shareplate'))
      .max(MAX_REPORT_EVIDENCE_PHOTOS, `Attach at most ${MAX_REPORT_EVIDENCE_PHOTOS} photos`)
      .default([]),
  })
  .superRefine((input, ctx) => {
    if (!REPORT_CATEGORY_TARGETS[input.category].includes(input.targetType)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['category'],
        message: 'This kind of problem cannot be reported here',
      });
    }
    if (input.category === 'food_safety_or_quality' && input.evidencePhotos.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['evidencePhotos'],
        message: 'Add at least one photo of the food problem',
      });
    }
  });

export type CreateReportInput = z.infer<typeof createReportSchema>;

/** `GET /reports/my` and `GET /admin/reports`. */
export const listReportsQuerySchema = z.object({
  status: z.enum(REPORT_STATUSES).optional(),
  category: z.enum(REPORT_CATEGORIES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type ListReportsQuery = z.infer<typeof listReportsQuerySchema>;

/**
 * `POST /admin/reports/:id/resolve` (FR-46). Dismissing never takes action; outcome notes
 * are always required (UI-6).
 */
export const resolveReportSchema = z
  .object({
    status: z.enum(['resolved', 'dismissed']),
    resolutionAction: z.enum(RESOLUTION_ACTIONS),
    outcomeNotes: z.string().trim().min(5, 'Outcome notes are required').max(1000),
  })
  .refine((input) => input.status === 'resolved' || input.resolutionAction === 'none', {
    path: ['resolutionAction'],
    message: 'A dismissed report cannot take a moderation action',
  });

export type ResolveReportInput = z.infer<typeof resolveReportSchema>;
