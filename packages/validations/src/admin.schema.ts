import { z } from 'zod';

export const adminModerateUserSchema = z.object({
  reason: z.string().trim().min(5, 'Reason must be at least 5 characters').max(500),
});

export type AdminModerateUserInput = z.infer<typeof adminModerateUserSchema>;
