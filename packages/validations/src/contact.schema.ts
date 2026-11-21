import { CONTACT_INQUIRY_LIMITS as LIMITS } from '@shareplate/common';
import { z } from 'zod';

const phoneRegex = /^\+?[1-9]\d{7,14}$/;

/** A blank optional field means "not provided", not an empty (invalid) value. */
const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

/** `POST /public/contact` (FR-58): a Guest's or user's message to Shareplat support. */
export const contactInquirySchema = z.object({
  name: z
    .string()
    .trim()
    .min(LIMITS.NAME.MIN, `Name must be at least ${LIMITS.NAME.MIN} characters`)
    .max(LIMITS.NAME.MAX),
  email: z.string().trim().max(LIMITS.EMAIL_MAX).email('Invalid email address'),
  phone: z.preprocess(
    blankToUndefined,
    z.string().trim().max(LIMITS.PHONE_MAX).regex(phoneRegex, 'Invalid phone number').optional(),
  ),
  subject: z
    .string()
    .trim()
    .min(LIMITS.SUBJECT.MIN, `Subject must be at least ${LIMITS.SUBJECT.MIN} characters`)
    .max(LIMITS.SUBJECT.MAX),
  message: z
    .string()
    .trim()
    .min(LIMITS.MESSAGE.MIN, `Message must be at least ${LIMITS.MESSAGE.MIN} characters`)
    .max(LIMITS.MESSAGE.MAX),
});

export type ContactInquiryInput = z.infer<typeof contactInquirySchema>;
