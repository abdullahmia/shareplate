import { z } from 'zod';

export const createRatingSchema = z.object({
  score: z.number().int().min(1, 'Minimum rating is 1').max(5, 'Maximum rating is 5'),
  comment: z.string().trim().max(500).optional(),
});

export type CreateRatingInput = z.infer<typeof createRatingSchema>;
