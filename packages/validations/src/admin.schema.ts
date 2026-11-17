import { z } from 'zod';

export const adminModerateUserSchema = z.object({
  reason: z.string().trim().min(5, 'Reason must be at least 5 characters').max(500),
});

export type AdminModerateUserInput = z.infer<typeof adminModerateUserSchema>;

export const contactInquirySchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  phone: z.string().trim().max(20).optional(),
  subject: z.string().trim().min(3).max(200),
  message: z.string().trim().min(10).max(2000),
});

export type ContactInquiryInput = z.infer<typeof contactInquirySchema>;
