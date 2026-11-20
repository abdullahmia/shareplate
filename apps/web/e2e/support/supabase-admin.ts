import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

/**
 * Service-role access to the Supabase project the API uses, for test setup and cleanup only.
 * Credentials come from the environment, falling back to `apps/api/.env`.
 */
function loadApiEnv(): Record<string, string | undefined> {
  const file = path.resolve(__dirname, '../../../api/.env');
  const fromFile = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};
  return { ...fromFile, ...process.env };
}

const env = loadApiEnv();

function required(name: string): string {
  const value = env[name];
  if (!value) {
    throw new Error(`${name} is required for E2E tests (set it in apps/api/.env)`);
  }
  return value;
}

export const API_URL = env.E2E_API_URL ?? 'http://localhost:4000/api/v1';

/** The API's fixed development OTP, when enabled (see AUTH_DEV_OTP_CODE in apps/api). */
export const DEV_OTP_CODE = env.AUTH_DEV_OTP_CODE?.trim() || null;

/** Some Supabase projects reject reserved domains; override with E2E_EMAIL_DOMAIN. */
const EMAIL_DOMAIN = env.E2E_EMAIL_DOMAIN ?? 'example.com';

const VERIFICATION_BUCKET = 'verification-docs';
const LISTING_PHOTOS_BUCKET = 'listing-photos';

// Never signs in, so every call runs with the service key
export const supabaseAdmin = createClient(
  required('SUPABASE_URL'),
  required('SUPABASE_SECRET_KEY'),
  {
    auth: { autoRefreshToken: false, persistSession: false },
  },
);

export function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${randomBytes(3).toString('hex')}@${EMAIL_DOMAIN}`;
}

export function randomPassword(): string {
  return `E2e!${randomBytes(12).toString('base64url')}`;
}

export async function findUserIdByEmail(email: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('email', email)
    .maybeSingle();
  if (error) throw new Error(`Looking up ${email} failed: ${error.message}`);
  return data?.id ?? null;
}

/**
 * Creates the shared E2E administrator, or resets its password if it already exists. It is
 * reused across runs rather than deleted: the audit log keeps every admin decision for a
 * year and blocks deleting its actor (NFR-20).
 */
export async function ensureAdminUser(): Promise<{ email: string; password: string }> {
  const email = env.E2E_ADMIN_EMAIL ?? `e2e-admin@${EMAIL_DOMAIN}`;
  const password = randomPassword();

  let userId = await findUserIdByEmail(email);
  if (userId) {
    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, { password });
    if (error) throw new Error(`Resetting the E2E admin password failed: ${error.message}`);
  } else {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name: 'E2E Administrator' },
    });
    if (error || !data.user) {
      throw new Error(`Creating the E2E admin failed: ${error?.message ?? 'no user returned'}`);
    }
    userId = data.user.id;
  }

  // Administrators are promoted in public.users; sign-up never grants the role
  const { error } = await supabaseAdmin
    .from('users')
    .update({
      name: 'E2E Administrator',
      role: 'admin',
      status: 'active',
      failed_login_attempts: 0,
      locked_until: null,
    })
    .eq('id', userId);
  if (error) throw new Error(`Promoting the E2E admin failed: ${error.message}`);

  return { email, password };
}

/**
 * Issues a fresh sign-up OTP for an unconfirmed account without sending an email, as the
 * test cannot read a real inbox.
 */
export async function generateSignupOtp(email: string, password: string): Promise<string> {
  const { data, error } = await supabaseAdmin.auth.admin.generateLink({
    type: 'signup',
    email,
    password,
  });
  const otp = data?.properties?.email_otp;
  if (error || !otp) {
    throw new Error(`Generating a sign-up OTP failed: ${error?.message ?? 'no OTP returned'}`);
  }
  if (!/^\d{6}$/.test(otp)) {
    throw new Error(
      `The Supabase project issues ${otp.length}-digit OTPs, but the app requires 6 (Spec 02). ` +
        'Set Authentication → Sign In / Providers → Email → Email OTP Length to 6.',
    );
  }
  return otp;
}

/**
 * Deletes a test user with its organization's verification files. Files go first: deleting
 * the user cascades to the document rows that record their paths.
 */
export async function deleteTestUser(email: string): Promise<void> {
  const userId = await findUserIdByEmail(email);
  if (!userId) return;

  // Claims reference listings and organizations with ON DELETE RESTRICT, so they go first:
  // the user's own claims, and claims on listings the user posted. Handover ledger rows
  // restrict deleting claims and listings in turn, so they go before the claims.
  const { data: listings } = await supabaseAdmin.from('listings').select('id').eq('donor_id', userId);
  const listingIds = (listings ?? []).map((listing) => listing.id);
  await supabaseAdmin.from('handover_ledger').delete().eq('recipient_id', userId);
  await supabaseAdmin.from('claims').delete().eq('recipient_id', userId);
  if (listingIds.length > 0) {
    await supabaseAdmin.from('handover_ledger').delete().in('listing_id', listingIds);
    await supabaseAdmin.from('claims').delete().in('listing_id', listingIds);
  }

  const { data: orgs } = await supabaseAdmin
    .from('organizations')
    .select('id')
    .eq('owner_user_id', userId);
  for (const org of orgs ?? []) {
    const { data: files } = await supabaseAdmin.storage.from(VERIFICATION_BUCKET).list(org.id);
    const paths = (files ?? []).map((file) => `${org.id}/${file.name}`);
    if (paths.length > 0) {
      await supabaseAdmin.storage.from(VERIFICATION_BUCKET).remove(paths);
    }
  }

  for (const bucket of [LISTING_PHOTOS_BUCKET, 'report-evidence']) {
    const { data: photos } = await supabaseAdmin.storage.from(bucket).list(userId);
    const photoPaths = (photos ?? []).map((file) => `${userId}/${file.name}`);
    if (photoPaths.length > 0) {
      await supabaseAdmin.storage.from(bucket).remove(photoPaths);
    }
  }

  const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
  if (error) throw new Error(`Deleting test user ${email} failed: ${error.message}`);
}

/**
 * Creates an already verified, active account, for flows that do not test registration
 * itself (UC-01 covers sign-up and OTP).
 */
export async function createActiveUser(
  role: 'donor' | 'recipient',
  name: string,
): Promise<{ id: string; email: string; password: string }> {
  const email = uniqueEmail(`e2e-${role}`);
  const password = randomPassword();
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name, role },
  });
  if (error || !data.user) {
    throw new Error(`Creating the E2E ${role} failed: ${error?.message ?? 'no user returned'}`);
  }
  const { error: activateError } = await supabaseAdmin
    .from('users')
    .update({ status: 'active' })
    .eq('id', data.user.id);
  if (activateError) throw new Error(`Activating the E2E ${role} failed: ${activateError.message}`);
  return { id: data.user.id, email, password };
}

/** A valid 1x1 PNG, so listing photo thumbnails render. */
export function samplePng(): Buffer {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
  );
}

/** A small, valid one-page PDF, so the admin document preview has something to render. */
export function samplePdf(): Buffer {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    null, // content stream, built below
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const text = 'BT /F1 18 Tf 24 72 Td (Registration Certificate) Tj ET';
  objects[3] = `<< /Length ${text.length} >>\nstream\n${text}\nendstream`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf);
}

/** Signs in through the API, for test setup that needs a user's access token. */
export async function apiLogin(email: string, password: string): Promise<string> {
  const response = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: email, password }),
  });
  const body = (await response.json()) as { accessToken?: string; message?: string };
  if (!response.ok || !body.accessToken) {
    throw new Error(`E2E sign-in for ${email} failed: ${body.message ?? response.status}`);
  }
  return body.accessToken;
}

/**
 * An active Recipient whose organization is already approved, for flows after verification
 * (UC-01 covers the verification itself).
 */
export async function createVerifiedRecipient(
  orgName: string,
): Promise<{ id: string; email: string; password: string; organizationId: string }> {
  const user = await createActiveUser('recipient', orgName);
  const { data: org, error } = await supabaseAdmin
    .from('organizations')
    .insert({
      owner_user_id: user.id,
      org_role: 'recipient',
      name: orgName,
      org_type: 'shelter',
      registration_number: `NGO-E2E-${Date.now()}`,
      contact_person_name: 'Rahima Begum',
      contact_phone: '+8801711000000',
      address_line: 'House 12, Road 5, Dhanmondi, Dhaka',
      verification_status: 'approved',
      verified_badge: true,
    })
    .select('id')
    .single();
  if (error || !org) throw new Error(`Creating the E2E organization failed: ${error?.message}`);
  const { error: memberError } = await supabaseAdmin
    .from('organization_members')
    .insert({ organization_id: org.id, user_id: user.id, member_role: 'owner' });
  if (memberError) throw new Error(`Adding the E2E organization member failed: ${memberError.message}`);
  return { ...user, organizationId: org.id };
}

/**
 * Posts a listing as the given donor through the API, in Dhanmondi, available now for the
 * next 3 hours (Spec 04).
 */
export async function createListingViaApi(
  donorToken: string,
  overrides: Record<string, unknown> = {},
): Promise<{ id: string; title: string }> {
  const headers = { Authorization: `Bearer ${donorToken}` };
  const reference = (await (await fetch(`${API_URL}/reference-data`)).json()) as {
    categories: { id: string; slug: string }[];
    units: { id: string; code: string }[];
    areas: { id: string; slug: string; lat: number; lng: number }[];
  };
  const area = reference.areas.find((a) => a.slug === 'dhanmondi') ?? reference.areas[0]!;
  const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
  const response = await fetch(`${API_URL}/listings`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: `E2E Biryani ${Date.now()}`,
      categoryId: (reference.categories.find((c) => c.slug === 'cooked-meals') ?? reference.categories[0]!).id,
      quantity: 20,
      unitId: (reference.units.find((u) => u.code === 'portions') ?? reference.units[0]!).id,
      dietaryTags: ['halal'],
      storageNotes: 'Kept hot in insulated containers',
      preparedAt: at(-1),
      pickupWindowStart: at(0),
      pickupWindowEnd: at(3),
      expiresAt: at(4),
      areaId: area.id,
      exactAddress: 'House 7, Road 9, Dhanmondi, Dhaka',
      lat: area.lat,
      lng: area.lng,
      contactPhone: '+8801711000000',
      safetyConfirmed: true,
      ...overrides,
    }),
  });
  const body = (await response.json()) as { id?: string; title?: string; message?: string };
  if (!response.ok || !body.id) throw new Error(`Creating the E2E listing failed: ${body.message}`);
  return { id: body.id, title: body.title! };
}
