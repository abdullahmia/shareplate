import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { describe, expect, it } from 'vitest';
import { formatPhone, findCountry, parsePhone } from '@/lib/utils/phone.utils';
import { FormPhoneField } from './form-phone-field.component';

describe('phone utils', () => {
  it('reads international numbers with the longest matching country code', () => {
    expect(parsePhone('+8801711000000')).toMatchObject({ country: { iso: 'BD' }, nationalNumber: '1711000000' });
    expect(parsePhone('+971501234567')).toMatchObject({ country: { iso: 'AE' }, nationalNumber: '501234567' });
    expect(parsePhone('+44 7700-900123')).toMatchObject({ country: { iso: 'GB' }, nationalNumber: '7700900123' });
  });

  it('keeps the chosen country when a code is shared (+1)', () => {
    expect(parsePhone('+14165550123', 'CA').country.iso).toBe('CA');
    expect(parsePhone('+12025550123', 'US').country.iso).toBe('US');
  });

  it('reads numbers without a code as Bangladeshi and drops the trunk 0', () => {
    expect(parsePhone('01711-000000')).toMatchObject({ country: { iso: 'BD' }, nationalNumber: '1711000000' });
  });

  it('formats as +<code><number>, or empty when there is no number', () => {
    expect(formatPhone(findCountry('BD'), '1711000000')).toBe('+8801711000000');
    expect(formatPhone(findCountry('BD'), '')).toBe('');
  });
});

let readValues: () => { phone?: string } = () => ({});

function Harness({ defaultPhone }: { defaultPhone?: string }) {
  const { control, getValues } = useForm<{ phone?: string }>({ defaultValues: { phone: defaultPhone } });
  readValues = getValues;
  return <FormPhoneField control={control} name="phone" id="phone" label="Contact phone" />;
}

describe('<FormPhoneField />', () => {
  it('defaults to Bangladesh and stores a local number in international format', () => {
    render(<Harness />);
    expect(screen.getByRole('combobox', { name: 'Country code' })).toHaveValue('BD');

    fireEvent.change(screen.getByLabelText('Contact phone'), { target: { value: '01711000000' } });

    expect(screen.getByLabelText('Contact phone')).toHaveValue('1711000000');
    expect(readValues().phone).toBe('+8801711000000');
  });

  it('changes the stored code when another country is picked', () => {
    render(<Harness defaultPhone="+8801711000000" />);

    fireEvent.change(screen.getByRole('combobox', { name: 'Country code' }), { target: { value: 'IN' } });

    expect(readValues().phone).toBe('+911711000000');
  });

  it('picks the country from a pasted international number', () => {
    render(<Harness />);

    fireEvent.change(screen.getByLabelText('Contact phone'), { target: { value: '+971 50 123 4567' } });

    expect(screen.getByRole('combobox', { name: 'Country code' })).toHaveValue('AE');
    expect(readValues().phone).toBe('+971501234567');
  });

  it('shows a saved number split into country and number', () => {
    render(<Harness defaultPhone="+447700900123" />);

    expect(screen.getByRole('combobox', { name: 'Country code' })).toHaveValue('GB');
    expect(screen.getByLabelText('Contact phone')).toHaveValue('7700900123');
  });
});
