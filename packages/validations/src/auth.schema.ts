import { DONOR_TYPES } from '@shareplate/common';
import { z } from 'zod';

const phoneRegex = /^\+?[1-9]\d{7,14}$/;

/** A blank optional field means "not provided", not an empty (invalid) value. */
const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
    email: z.string().trim().email('Invalid email address').optional(),
    phone: z.preprocess(
      blankToUndefined,
      z.string().trim().regex(phoneRegex, 'Invalid phone number').optional(),
    ),
    password: z.string().min(8, 'Password must be at least 8 characters').max(72),
    role: z.enum(['donor', 'recipient']),
    donorType: z.enum(DONOR_TYPES).optional(),
    termsAccepted: z.literal(true, {
      errorMap: () => ({ message: 'You must accept the Terms of Use and Privacy Policy' }),
    }),
  })
  .refine((data) => Boolean(data.email || data.phone), {
    message: 'Either email or phone number is required',
    path: ['email'],
  });

export type RegisterInput = z.infer<typeof registerSchema>;

export const verifyOtpSchema = z.object({
  identifier: z.string().trim().min(3, 'Email or phone is required'),
  code: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
});

export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;

export const resendOtpSchema = z.object({
  identifier: z.string().trim().min(3, 'Email or phone is required'),
});

export type ResendOtpInput = z.infer<typeof resendOtpSchema>;

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Email or phone is required'),
  password: z.string().min(1, 'Password is required'),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const passwordResetRequestSchema = z.object({
  identifier: z.string().trim().min(3, 'Email or phone is required'),
});

export type PasswordResetRequestInput = z.infer<typeof passwordResetRequestSchema>;

export const passwordResetConfirmSchema = z.object({
  identifier: z.string().trim().min(3, 'Email or phone is required').optional(),
  token: z.string().min(1, 'Reset token or OTP is required'),
  newPassword: z.string().min(8, 'Password must be at least 8 characters').max(72),
});

export type PasswordResetConfirmInput = z.infer<typeof passwordResetConfirmSchema>;

export const googleOAuthCallbackSchema = z.object({
  accessToken: z.string().min(1, 'Google OAuth access token is required'),
  role: z.enum(['donor', 'recipient']).default('donor'),
  donorType: z.enum(DONOR_TYPES).optional(),
  termsAccepted: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the Terms of Use and Privacy Policy' }),
  }),
});

export type GoogleOAuthCallbackInput = z.infer<typeof googleOAuthCallbackSchema>;
