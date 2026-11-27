export interface CountryDialCode {
  /** ISO 3166-1 alpha-2 code, e.g. `BD`. */
  iso: string;
  name: string;
  /** International dialling code without the `+`, e.g. `880`. */
  dialCode: string;
}

/** Country used when a phone number has no country code yet. */
export const DEFAULT_PHONE_COUNTRY = 'BD';

/**
 * Countries offered by phone fields: Bangladesh first, then alphabetical. Add a country here
 * to offer it everywhere; numbers are stored in international format (`+<dialCode><number>`).
 */
export const COUNTRY_DIAL_CODES: readonly CountryDialCode[] = [
  { iso: 'BD', name: 'Bangladesh', dialCode: '880' },
  { iso: 'AF', name: 'Afghanistan', dialCode: '93' },
  { iso: 'AR', name: 'Argentina', dialCode: '54' },
  { iso: 'AU', name: 'Australia', dialCode: '61' },
  { iso: 'AT', name: 'Austria', dialCode: '43' },
  { iso: 'BH', name: 'Bahrain', dialCode: '973' },
  { iso: 'BE', name: 'Belgium', dialCode: '32' },
  { iso: 'BT', name: 'Bhutan', dialCode: '975' },
  { iso: 'BR', name: 'Brazil', dialCode: '55' },
  { iso: 'CA', name: 'Canada', dialCode: '1' },
  { iso: 'CN', name: 'China', dialCode: '86' },
  { iso: 'DK', name: 'Denmark', dialCode: '45' },
  { iso: 'EG', name: 'Egypt', dialCode: '20' },
  { iso: 'FI', name: 'Finland', dialCode: '358' },
  { iso: 'FR', name: 'France', dialCode: '33' },
  { iso: 'DE', name: 'Germany', dialCode: '49' },
  { iso: 'GR', name: 'Greece', dialCode: '30' },
  { iso: 'HK', name: 'Hong Kong', dialCode: '852' },
  { iso: 'IN', name: 'India', dialCode: '91' },
  { iso: 'ID', name: 'Indonesia', dialCode: '62' },
  { iso: 'IR', name: 'Iran', dialCode: '98' },
  { iso: 'IQ', name: 'Iraq', dialCode: '964' },
  { iso: 'IE', name: 'Ireland', dialCode: '353' },
  { iso: 'IT', name: 'Italy', dialCode: '39' },
  { iso: 'JP', name: 'Japan', dialCode: '81' },
  { iso: 'JO', name: 'Jordan', dialCode: '962' },
  { iso: 'KE', name: 'Kenya', dialCode: '254' },
  { iso: 'KW', name: 'Kuwait', dialCode: '965' },
  { iso: 'LB', name: 'Lebanon', dialCode: '961' },
  { iso: 'MY', name: 'Malaysia', dialCode: '60' },
  { iso: 'MV', name: 'Maldives', dialCode: '960' },
  { iso: 'MX', name: 'Mexico', dialCode: '52' },
  { iso: 'MM', name: 'Myanmar', dialCode: '95' },
  { iso: 'NP', name: 'Nepal', dialCode: '977' },
  { iso: 'NL', name: 'Netherlands', dialCode: '31' },
  { iso: 'NZ', name: 'New Zealand', dialCode: '64' },
  { iso: 'NG', name: 'Nigeria', dialCode: '234' },
  { iso: 'NO', name: 'Norway', dialCode: '47' },
  { iso: 'OM', name: 'Oman', dialCode: '968' },
  { iso: 'PK', name: 'Pakistan', dialCode: '92' },
  { iso: 'PH', name: 'Philippines', dialCode: '63' },
  { iso: 'PL', name: 'Poland', dialCode: '48' },
  { iso: 'PT', name: 'Portugal', dialCode: '351' },
  { iso: 'QA', name: 'Qatar', dialCode: '974' },
  { iso: 'RU', name: 'Russia', dialCode: '7' },
  { iso: 'SA', name: 'Saudi Arabia', dialCode: '966' },
  { iso: 'SG', name: 'Singapore', dialCode: '65' },
  { iso: 'ZA', name: 'South Africa', dialCode: '27' },
  { iso: 'KR', name: 'South Korea', dialCode: '82' },
  { iso: 'ES', name: 'Spain', dialCode: '34' },
  { iso: 'LK', name: 'Sri Lanka', dialCode: '94' },
  { iso: 'SE', name: 'Sweden', dialCode: '46' },
  { iso: 'CH', name: 'Switzerland', dialCode: '41' },
  { iso: 'TH', name: 'Thailand', dialCode: '66' },
  { iso: 'TR', name: 'Turkey', dialCode: '90' },
  { iso: 'AE', name: 'United Arab Emirates', dialCode: '971' },
  { iso: 'GB', name: 'United Kingdom', dialCode: '44' },
  { iso: 'US', name: 'United States', dialCode: '1' },
  { iso: 'VN', name: 'Vietnam', dialCode: '84' },
];
