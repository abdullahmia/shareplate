'use client';

import { CONTACT_INQUIRY_LIMITS } from '@shareplate/common';
import { type ContactInquiryInput, contactInquirySchema } from '@shareplate/validations';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { FormTextareaField } from '@/lib/components/common/form-textarea-field.component';
import { ApiClientError } from '@/lib/config/api-error.config';
import { useZodForm } from '@/lib/hooks/use-zod-form.hook';
import { useSubmitContactInquiry } from '@/lib/services/public/use-submit-contact-inquiry.service';
import { useUiStore } from '@/lib/stores/ui.store';
import { Button } from '@/lib/ui/button.ui';
import { interpolate } from '@/lib/utils/i18n.utils';

const EMPTY_FORM = { name: '', email: '', phone: '', subject: '', message: '' };

/**
 * Contact form (FR-58) backed by `POST /public/contact`. Field rules come from the shared
 * schema; messages are shown in the active language. The API allows 3 messages per 15 minutes
 * per IP, and a 429 gets its own explanation.
 */
export function ContactForm() {
  const dictionary = useUiStore((s) => s.dictionary);
  const locale = useUiStore((s) => s.locale);
  const t = dictionary.contact;
  const submitInquiry = useSubmitContactInquiry();
  const [status, setStatus] = React.useState<{ variant: 'success' | 'error'; message: string } | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useZodForm(contactInquirySchema, { defaultValues: EMPTY_FORM });

  const messageLength = watch('message')?.length ?? 0;
  const fieldError = (field: keyof ContactInquiryInput) => (errors[field] ? t.errors[field] : undefined);

  const onSubmit = async (values: ContactInquiryInput) => {
    setStatus(null);
    try {
      await submitInquiry.mutateAsync(values);
      reset(EMPTY_FORM);
      setStatus({ variant: 'success', message: t.success });
    } catch (error) {
      const rateLimited = error instanceof ApiClientError && error.statusCode === 429;
      setStatus({ variant: 'error', message: rateLimited ? t.errors.rateLimited : t.errors.generic });
    }
  };

  return (
    <form
      method="post"
      noValidate
      aria-labelledby="contact-form-heading"
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-5"
    >
      <div>
        <h2 id="contact-form-heading" className="font-display text-xl font-medium text-stone-900">
          {t.formHeading}
        </h2>
        <p className="mt-1 text-sm text-stone-600">{t.requiredNote}</p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormTextField
          id="contact-name"
          label={t.fields.name}
          autoComplete="name"
          required
          maxLength={CONTACT_INQUIRY_LIMITS.NAME.MAX}
          error={fieldError('name')}
          {...register('name')}
        />
        <FormTextField
          id="contact-email"
          type="email"
          label={t.fields.email}
          autoComplete="email"
          inputMode="email"
          required
          maxLength={CONTACT_INQUIRY_LIMITS.EMAIL_MAX}
          error={fieldError('email')}
          {...register('email')}
        />
      </div>
      <FormTextField
        id="contact-phone"
        type="tel"
        label={t.fields.phone}
        hint={t.fields.phoneHint}
        autoComplete="tel"
        inputMode="tel"
        maxLength={CONTACT_INQUIRY_LIMITS.PHONE_MAX}
        error={fieldError('phone')}
        {...register('phone')}
      />
      <FormTextField
        id="contact-subject"
        label={t.fields.subject}
        required
        maxLength={CONTACT_INQUIRY_LIMITS.SUBJECT.MAX}
        error={fieldError('subject')}
        {...register('subject')}
      />
      <FormTextareaField
        id="contact-message"
        label={t.fields.message}
        rows={6}
        required
        maxLength={CONTACT_INQUIRY_LIMITS.MESSAGE.MAX}
        hint={interpolate(
          t.fields.messageHint,
          { count: messageLength, max: CONTACT_INQUIRY_LIMITS.MESSAGE.MAX },
          locale,
        )}
        error={fieldError('message')}
        {...register('message')}
      />

      <div aria-live="polite">{status && <FormAlert variant={status.variant} message={status.message} />}</div>

      <Button type="submit" size="lg" disabled={isSubmitting} className="w-full sm:w-auto">
        {isSubmitting ? t.submitting : t.submit}
      </Button>
    </form>
  );
}
