/**
 * Creates (or resets) the shared test accounts listed in the README, so every role and
 * verification state can be tried out. Safe to run repeatedly: passwords, statuses and
 * organization states go back to the values below.
 *
 * Usage (from apps/api, reads SUPABASE_URL and SUPABASE_SECRET_KEY from .env):
 *   bun run seed:test-users
 */
import {
  type DonorType,
  type OrganizationType,
  STORAGE_BUCKETS,
  type UserRole,
  type VerificationStatus,
} from '@shareplate/common';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { loadEnvConfig } from '../src/config/env.config';

const TEST_PASSWORD = 'Shareplate@2026';

interface TestOrganization {
  name: string;
  orgType: OrganizationType;
  status: Extract<VerificationStatus, 'approved' | 'pending'>;
  registrationNumber: string;
  contactPersonName: string;
  contactPhone: string;
  addressLine: string;
  areaSlug: string;
  lat: number;
  lng: number;
  estimatedBeneficiaries?: number;
}

interface TestAccount {
  email: string;
  name: string;
  role: UserRole;
  donorType?: DonorType;
  organization?: TestOrganization;
}

const TEST_ACCOUNTS: TestAccount[] = [
  { email: 'admin@shareplate.test', name: 'Shareplate Admin', role: 'admin' },
  {
    email: 'donor@shareplate.test',
    name: 'Rafi Ahmed',
    role: 'donor',
    donorType: 'individual',
  },
  {
    email: 'restaurant@shareplate.test',
    name: 'Kacchi Bhai Dhanmondi',
    role: 'donor',
    donorType: 'restaurant',
    organization: {
      name: 'Kacchi Bhai Dhanmondi',
      orgType: 'restaurant',
      status: 'approved',
      registrationNumber: 'TL-DHK-2026-0142',
      contactPersonName: 'Mahbub Rahman',
      contactPhone: '+8801711000101',
      addressLine: 'House 21, Road 27, Dhanmondi, Dhaka',
      areaSlug: 'dhanmondi',
      lat: 23.7461,
      lng: 90.3742,
    },
  },
  {
    email: 'grocery.pending@shareplate.test',
    name: 'Fresh Basket Gulshan',
    role: 'donor',
    donorType: 'grocery',
    organization: {
      name: 'Fresh Basket Gulshan',
      orgType: 'grocery',
      status: 'pending',
      registrationNumber: 'TL-DHK-2026-0388',
      contactPersonName: 'Nusrat Jahan',
      contactPhone: '+8801711000104',
      addressLine: 'House 5, Road 45, Gulshan 2, Dhaka',
      areaSlug: 'gulshan',
      lat: 23.7925,
      lng: 90.4152,
    },
  },
  {
    email: 'shelter@shareplate.test',
    name: 'Asha Shelter Home',
    role: 'recipient',
    organization: {
      name: 'Asha Shelter Home',
      orgType: 'shelter',
      status: 'approved',
      registrationNumber: 'NGO-AB-2026-0077',
      contactPersonName: 'Rahima Begum',
      contactPhone: '+8801711000102',
      addressLine: 'House 9, Road 6, Mohammadpur, Dhaka',
      areaSlug: 'mohammadpur',
      lat: 23.7662,
      lng: 90.3589,
      estimatedBeneficiaries: 120,
    },
  },
  {
    email: 'ngo.pending@shareplate.test',
    name: 'Hope Foundation Bangladesh',
    role: 'recipient',
    organization: {
      name: 'Hope Foundation Bangladesh',
      orgType: 'ngo',
      status: 'pending',
      registrationNumber: 'NGO-AB-2026-0193',
      contactPersonName: 'Tanvir Hossain',
      contactPhone: '+8801711000103',
      addressLine: 'Plot 14, Section 10, Mirpur, Dhaka',
      areaSlug: 'mirpur',
      lat: 23.8223,
      lng: 90.3654,
      estimatedBeneficiaries: 300,
    },
  },
  { email: 'kitchen.new@shareplate.test', name: 'Mirpur Community Kitchen', role: 'recipient' },
];

/** A one-page PDF, so the admin review page has a real document to open. */
function buildSamplePdf(title: string): Buffer {
  const escape = (text: string) => text.replace(/[\\()]/g, (char) => `\\${char}`);
  const content = [
    'BT /F1 18 Tf 72 760 Td',
    `(${escape(title)}) Tj`,
    '0 -28 Td /F1 12 Tf (Sample registration certificate - for testing only) Tj',
    'ET',
  ].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

function check<T>(
  result: { data: T; error: null } | { error: { message: string } },
  action: string,
): T {
  if (result.error) {
    throw new Error(`${action}: ${result.error.message}`);
  }
  return (result as { data: T }).data;
}

async function listAuthUsersByEmail(supabase: SupabaseClient): Promise<Map<string, User>> {
  const byEmail = new Map<string, User>();
  for (let page = 1; ; page += 1) {
    const { users } = check(
      await supabase.auth.admin.listUsers({ page, perPage: 1000 }),
      'List auth users',
    );
    for (const user of users) {
      if (user.email) byEmail.set(user.email.toLowerCase(), user);
    }
    if (users.length < 1000) return byEmail;
  }
}

async function upsertAuthUser(
  supabase: SupabaseClient,
  existing: User | undefined,
  account: TestAccount,
): Promise<string> {
  const attributes = {
    email: account.email,
    password: TEST_PASSWORD,
    email_confirm: true,
    // Informational only: the API reads role and status from public.users
    user_metadata: { name: account.name, role: account.role, status: 'active', language: 'en' },
  };
  const { user } = existing
    ? check(await supabase.auth.admin.updateUserById(existing.id, attributes), 'Update auth user')
    : check(await supabase.auth.admin.createUser(attributes), 'Create auth user');
  return user.id;
}

async function upsertOrganization(
  supabase: SupabaseClient,
  userId: string,
  account: TestAccount,
  organization: TestOrganization,
  adminId: string,
  areaIds: Map<string, string>,
): Promise<string> {
  const approved = organization.status === 'approved';
  const fields = {
    owner_user_id: userId,
    org_role: account.role,
    name: organization.name,
    org_type: organization.orgType,
    registration_number: organization.registrationNumber,
    contact_person_name: organization.contactPersonName,
    contact_phone: organization.contactPhone,
    address_line: organization.addressLine,
    area_id: areaIds.get(organization.areaSlug) ?? null,
    location: `SRID=4326;POINT(${organization.lng} ${organization.lat})`,
    estimated_beneficiaries: organization.estimatedBeneficiaries ?? null,
    verification_status: organization.status,
    verified_badge: approved,
    admin_review_reason: null,
    reviewed_by: approved ? adminId : null,
    reviewed_at: approved ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  };

  const membership = check(
    await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', userId)
      .maybeSingle<{ organization_id: string }>(),
    'Find membership',
  );
  if (membership) {
    check(
      await supabase.from('organizations').update(fields).eq('id', membership.organization_id),
      'Reset organization',
    );
    return membership.organization_id;
  }

  const created = check(
    await supabase.from('organizations').insert(fields).select('id').single<{ id: string }>(),
    'Create organization',
  );
  check(
    await supabase
      .from('organization_members')
      .insert({ organization_id: created.id, user_id: userId, member_role: 'owner' }),
    'Create membership',
  );
  return created.id;
}

async function ensureVerificationDocument(
  supabase: SupabaseClient,
  organizationId: string,
  organizationName: string,
): Promise<void> {
  const { count, error } = await supabase
    .from('organization_documents')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId);
  if (error) {
    throw new Error(`Count verification documents: ${error.message}`);
  }
  if (count) return;

  const pdf = buildSamplePdf(organizationName);
  const filePath = `${organizationId}/${randomUUID()}.pdf`;
  check(
    await supabase.storage
      .from(STORAGE_BUCKETS.VERIFICATION_DOCS)
      .upload(filePath, pdf, { contentType: 'application/pdf', upsert: false }),
    'Upload verification document',
  );
  check(
    await supabase.from('organization_documents').insert({
      organization_id: organizationId,
      document_type: 'registration_certificate',
      file_path: filePath,
      file_name: 'registration-certificate.pdf',
      mime_type: 'application/pdf',
      file_size_bytes: pdf.length,
    }),
    'Save verification document',
  );
}

async function main() {
  const env = loadEnvConfig();
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to create shared test accounts with NODE_ENV=production');
  }

  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  console.log(`Seeding test accounts in ${env.SUPABASE_URL}`);

  const areas = check(
    await supabase.from('areas').select('id, slug').returns<{ id: string; slug: string }[]>(),
    'Load areas',
  );
  const areaIds = new Map(areas.map((area) => [area.slug, area.id]));
  const authUsers = await listAuthUsersByEmail(supabase);

  const userIds = new Map<string, string>();
  for (const account of TEST_ACCOUNTS) {
    const userId = await upsertAuthUser(supabase, authUsers.get(account.email), account);
    userIds.set(account.email, userId);

    check(
      await supabase.from('users').upsert({
        id: userId,
        name: account.name,
        email: account.email,
        role: account.role,
        donor_type: account.donorType ?? null,
        status: 'active',
        language: 'en',
        failed_login_attempts: 0,
        locked_until: null,
        deletion_requested_at: null,
        updated_at: new Date().toISOString(),
      }),
      `Save profile for ${account.email}`,
    );
    check(
      await supabase
        .from('user_private_details')
        .upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true }),
      'Save private details',
    );
  }

  // Organizations come once every account exists, so approved ones can name the admin reviewer
  const adminId = userIds.get('admin@shareplate.test')!;
  for (const account of TEST_ACCOUNTS) {
    const userId = userIds.get(account.email)!;
    let organizationState = '-';
    if (account.organization) {
      const organizationId = await upsertOrganization(
        supabase,
        userId,
        account,
        account.organization,
        adminId,
        areaIds,
      );
      await ensureVerificationDocument(supabase, organizationId, account.organization.name);
      organizationState = `${account.organization.name} (${account.organization.status})`;
    }
    console.log(`  ${account.role.padEnd(9)} ${account.email.padEnd(30)} ${organizationState}`);
  }

  console.log(`\nAll test accounts use the password: ${TEST_PASSWORD}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
